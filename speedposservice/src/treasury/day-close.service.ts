import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { postShopAccountEntry } from '../common/account-ledger';
import { getOrOpenDayClose } from '../common/day-close';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { shopScopeWhere } from '../shops/shop-scope';
import { PreviewDayQueryDto } from './dto/preview-day.query.dto';
import { CloseDayDto } from './dto/close-day.dto';
import { ListDayClosesQueryDto } from './dto/list-day-closes.query.dto';

const DAY_CLOSE_SELECT = {
  id: true,
  shopId: true,
  businessDate: true,
  status: true,
  openedAt: true,
  closedAt: true,
  closedById: true,
  closedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  notes: true,
  accounts: {
    select: { id: true, accountId: true, openingBalance: true, expectedBalance: true, countedBalance: true, variance: true, varianceNote: true },
  },
} as const;

@Injectable()
export class DayCloseService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The self-correcting invariant this whole module leans on: every close()
   * posts an ADJUSTMENT entry that forces ShopAccount.currentBalance to
   * exactly the counted figure. So from the moment a day closes, the live
   * currentBalance IS tomorrow's opening - nothing here needs to separately
   * track or recompute it, it just falls out of the ledger.
   */
  private async getOpeningBalance(prisma: PrismaService | Prisma.TransactionClient, accountId: string, businessDate: Date): Promise<Prisma.Decimal> {
    const priorEntry = await prisma.shopAccountEntry.findFirst({
      where: { accountId, businessDate: { lt: businessDate } },
      orderBy: { occurredAt: 'desc' },
      select: { balanceAfter: true },
    });
    return priorEntry?.balanceAfter ?? new Prisma.Decimal(0);
  }

  /** What a cashier reads before counting the drawer - opening, expected (live balance), and the entries that got it there. */
  async preview(companyId: string, claims: AuthClaims, query: PreviewDayQueryDto) {
    await assertShopAccess(this.prisma, claims, companyId, query.shopId);
    const businessDate = query.businessDate ? new Date(query.businessDate) : new Date();

    const accounts = await this.prisma.shopAccount.findMany({ where: { shopId: query.shopId, companyId } });

    const results = await Promise.all(
      accounts.map(async (account) => {
        const [opening, entries] = await Promise.all([
          this.getOpeningBalance(this.prisma, account.id, businessDate),
          this.prisma.shopAccountEntry.findMany({
            where: { accountId: account.id, businessDate },
            select: { id: true, direction: true, amount: true, source: true, occurredAt: true },
            orderBy: { occurredAt: 'asc' },
          }),
        ]);
        return { accountId: account.id, rail: account.rail, name: account.name, opening, expected: account.currentBalance, entries };
      }),
    );

    return { shopId: query.shopId, businessDate, accounts: results };
  }

  /**
   * Final - no reopen. Every account must be counted in one call (a partial
   * close would leave the day half-proved). A non-zero variance requires a
   * note and still posts - the point is to record reality, not to block it.
   */
  async close(companyId: string, claims: AuthClaims, dto: CloseDayDto, ip?: string) {
    await assertShopAccess(this.prisma, claims, companyId, dto.shopId);
    const businessDate = dto.businessDate ? new Date(dto.businessDate) : new Date();

    const existing = await this.prisma.dayClose.findUnique({ where: { shopId_businessDate: { shopId: dto.shopId, businessDate } } });
    if (existing?.status === 'CLOSED') {
      throw new ConflictException({ code: 'ALREADY_CLOSED', message: 'This day has already been closed' });
    }

    const accounts = await this.prisma.shopAccount.findMany({ where: { shopId: dto.shopId, companyId } });
    const accountsById = new Map(accounts.map((a) => [a.id, a]));

    for (const input of dto.accounts) {
      if (!accountsById.has(input.accountId)) throw new BadRequestException(`Account ${input.accountId} does not belong to this shop`);
    }
    if (dto.accounts.length !== accounts.length) {
      throw new BadRequestException('Every till for this shop must be counted to close the day');
    }
    for (const input of dto.accounts) {
      const account = accountsById.get(input.accountId)!;
      const variance = new Prisma.Decimal(input.countedBalance).sub(account.currentBalance);
      if (!variance.equals(0) && !input.varianceNote) {
        throw new BadRequestException(`varianceNote is required for ${account.name} - its count doesn't match the expected balance`);
      }
    }

    const performedById = claims.membershipId!;
    const closedAt = new Date();

    const dayCloseId = await this.prisma.$transaction(async (tx) => {
      const dayClose = await getOrOpenDayClose(tx, companyId, dto.shopId, businessDate);

      for (const input of dto.accounts) {
        const account = accountsById.get(input.accountId)!;
        const expected = account.currentBalance;
        const counted = new Prisma.Decimal(input.countedBalance);
        const variance = counted.sub(expected);
        const opening = await this.getOpeningBalance(tx, account.id, businessDate);

        await tx.dayCloseAccount.create({
          data: {
            dayCloseId: dayClose.id,
            accountId: account.id,
            openingBalance: opening,
            expectedBalance: expected,
            countedBalance: counted,
            variance,
            varianceNote: input.varianceNote,
          },
        });

        if (!variance.equals(0)) {
          await postShopAccountEntry(tx, {
            companyId,
            shopId: dto.shopId,
            rail: account.rail,
            direction: variance.gt(0) ? 'IN' : 'OUT',
            amount: variance.abs(),
            source: 'ADJUSTMENT',
            businessDate,
            recordedById: performedById,
          });
        }
      }

      await tx.dayClose.update({
        where: { id: dayClose.id },
        data: { status: 'CLOSED', closedAt, closedById: performedById, notes: dto.notes },
      });

      await recordAudit(tx, {
        companyId,
        shopId: dto.shopId,
        userId: claims.sub,
        action: 'dayClose.close',
        entityType: 'DayClose',
        entityId: dayClose.id,
        after: { businessDate, accounts: dto.accounts },
        ipAddress: ip,
      });

      return dayClose.id;
    });

    return this.findOne(companyId, claims, dayCloseId);
  }

  async list(companyId: string, claims: AuthClaims, query: ListDayClosesQueryDto) {
    const where: Prisma.DayCloseWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.dayClose.findMany({ where, select: DAY_CLOSE_SELECT, orderBy: { businessDate: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.dayClose.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const dayClose = await this.prisma.dayClose.findFirst({ where: { id, companyId, shop: shopScopeWhere(claims, companyId) }, select: DAY_CLOSE_SELECT });
    if (!dayClose) throw new NotFoundException('Day close not found');
    return dayClose;
  }
}
