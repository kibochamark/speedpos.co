import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { postShopAccountEntry } from '../common/account-ledger';
import { assertNoOlderOpenDay } from '../common/day-close';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { CreateAccountTransferDto } from './dto/create-account-transfer.dto';
import { ListAccountTransfersQueryDto } from './dto/list-account-transfers.query.dto';

const TRANSFER_SELECT = {
  id: true,
  fromAccountId: true,
  toAccountId: true,
  amount: true,
  reference: true,
  recordedById: true,
  recordedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  createdAt: true,
} as const;

@Injectable()
export class TransfersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Banking the day's cash, or moving cash onto M-Pesa - one AccountTransfer, two ShopAccountEntry legs (OUT then IN), same transaction. */
  async create(companyId: string, claims: AuthClaims, dto: CreateAccountTransferDto, ip?: string) {
    if (dto.fromAccountId === dto.toAccountId) throw new BadRequestException('fromAccountId and toAccountId must differ');

    const fromAccount = await this.prisma.shopAccount.findFirst({ where: { id: dto.fromAccountId, companyId } });
    if (!fromAccount) throw new BadRequestException('fromAccountId not found');
    const toAccount = await this.prisma.shopAccount.findFirst({ where: { id: dto.toAccountId, companyId } });
    if (!toAccount) throw new BadRequestException('toAccountId not found');

    await assertShopAccess(this.prisma, claims, companyId, fromAccount.shopId);
    await assertShopAccess(this.prisma, claims, companyId, toAccount.shopId);

    const businessDate = new Date();
    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    await assertNoOlderOpenDay(this.prisma, fromAccount.shopId, businessDate, settings?.requireDayCloseBeforeSales ?? false);

    const performedById = claims.membershipId!;
    const amount = new Prisma.Decimal(dto.amount);

    const transfer = await this.prisma.$transaction(async (tx) => {
      const created = await tx.accountTransfer.create({
        data: { companyId, fromAccountId: dto.fromAccountId, toAccountId: dto.toAccountId, amount, reference: dto.reference, recordedById: performedById },
      });

      await postShopAccountEntry(tx, {
        companyId,
        shopId: fromAccount.shopId,
        rail: fromAccount.rail,
        direction: 'OUT',
        amount,
        source: 'TRANSFER_OUT',
        transferId: created.id,
        businessDate,
        recordedById: performedById,
      });

      await postShopAccountEntry(tx, {
        companyId,
        shopId: toAccount.shopId,
        rail: toAccount.rail,
        direction: 'IN',
        amount,
        source: 'TRANSFER_IN',
        transferId: created.id,
        businessDate,
        recordedById: performedById,
      });

      await recordAudit(tx, {
        companyId,
        userId: claims.sub,
        action: 'accountTransfer.create',
        entityType: 'AccountTransfer',
        entityId: created.id,
        after: { fromAccountId: dto.fromAccountId, toAccountId: dto.toAccountId, amount: dto.amount },
        ipAddress: ip,
      });

      return tx.accountTransfer.findUniqueOrThrow({ where: { id: created.id }, select: TRANSFER_SELECT });
    });

    return transfer;
  }

  async list(companyId: string, claims: AuthClaims, query: ListAccountTransfersQueryDto) {
    // AccountTransfer spans two accounts, possibly in different shops - no
    // single `shop` relation to filter on, so scope mirrors
    // stock-transfers.service.ts's own cross-shop pattern (either leg's shop
    // counts as "touches a shop I can see").
    const shopScope: Prisma.AccountTransferWhereInput = claims.allShops
      ? {}
      : { OR: [{ fromAccount: { shopId: { in: claims.shopIds } } }, { toAccount: { shopId: { in: claims.shopIds } } }] };

    const where: Prisma.AccountTransferWhereInput = {
      companyId,
      AND: [
        shopScope,
        ...(query.accountId ? [{ OR: [{ fromAccountId: query.accountId }, { toAccountId: query.accountId }] }] : []),
      ],
    };

    const [data, total] = await Promise.all([
      this.prisma.accountTransfer.findMany({ where, select: TRANSFER_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.accountTransfer.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }
}
