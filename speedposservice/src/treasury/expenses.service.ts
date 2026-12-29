import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { postShopAccountEntry } from '../common/account-ledger';
import { assertNoOlderOpenDay } from '../common/day-close';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { shopScopeWhere } from '../shops/shop-scope';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ListExpensesQueryDto } from './dto/list-expenses.query.dto';

const EXPENSE_SELECT = {
  id: true,
  shopId: true,
  category: true,
  amount: true,
  paidFromAccountId: true,
  description: true,
  recordedById: true,
  recordedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  businessDate: true,
  createdAt: true,
} as const;

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Money leaving the till for a cost, not a sale - without this, "expected" cash permanently overstates reality. */
  async create(companyId: string, claims: AuthClaims, dto: CreateExpenseDto, ip?: string) {
    await assertShopAccess(this.prisma, claims, companyId, dto.shopId);

    const account = await this.prisma.shopAccount.findFirst({ where: { id: dto.paidFromAccountId, shopId: dto.shopId, companyId } });
    if (!account) throw new BadRequestException('paidFromAccountId does not belong to this shop');

    const businessDate = dto.businessDate ? new Date(dto.businessDate) : new Date();
    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    await assertNoOlderOpenDay(this.prisma, dto.shopId, businessDate, settings?.requireDayCloseBeforeSales ?? false);

    const performedById = claims.membershipId!;
    const amount = new Prisma.Decimal(dto.amount);

    const expense = await this.prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          companyId,
          shopId: dto.shopId,
          category: dto.category,
          amount,
          paidFromAccountId: dto.paidFromAccountId,
          description: dto.description,
          recordedById: performedById,
          businessDate,
        },
      });

      await postShopAccountEntry(tx, {
        companyId,
        shopId: dto.shopId,
        rail: account.rail,
        direction: 'OUT',
        amount,
        source: 'EXPENSE',
        expenseId: created.id,
        businessDate,
        recordedById: performedById,
      });

      await recordAudit(tx, {
        companyId,
        shopId: dto.shopId,
        userId: claims.sub,
        action: 'expense.create',
        entityType: 'Expense',
        entityId: created.id,
        after: { category: dto.category, amount: dto.amount, paidFromAccountId: dto.paidFromAccountId },
        ipAddress: ip,
      });

      return tx.expense.findUniqueOrThrow({ where: { id: created.id }, select: EXPENSE_SELECT });
    });

    return expense;
  }

  async list(companyId: string, claims: AuthClaims, query: ListExpensesQueryDto) {
    const where: Prisma.ExpenseWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.from || query.to
        ? { businessDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.expense.findMany({ where, select: EXPENSE_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.expense.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }
}
