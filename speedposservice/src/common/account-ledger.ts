import { Prisma } from 'generated/prisma/client';
import { MoneyDirection, MoneyRail, ShopAccountEntrySource } from 'generated/prisma/enums';
import { getOrOpenDayClose } from './day-close';

export interface PostShopAccountEntryInput {
  companyId: string;
  shopId: string;
  rail: MoneyRail;
  direction: MoneyDirection;
  amount: Prisma.Decimal;
  source: ShopAccountEntrySource;
  paymentId?: string;
  expenseId?: string;
  transferId?: string;
  businessDate: Date;
  recordedById: string;
}

/**
 * ShopAccountEntry mirrors StockMovement for money - the same atomic
 * increment shape as postStockMovement() (src/inventory/stock-ledger.ts),
 * just against ShopAccount.currentBalance instead of
 * ShopInventory.quantityOnHand. Placed in common/, not orders/, because
 * Refunds and Treasury will need this too, not just completing a sale.
 */
export async function postShopAccountEntry(tx: Prisma.TransactionClient, input: PostShopAccountEntryInput) {
  const account = await tx.shopAccount.findUniqueOrThrow({ where: { shopId_rail: { shopId: input.shopId, rail: input.rail } } });
  const delta = input.direction === 'IN' ? input.amount : input.amount.negated();

  const updated = await tx.shopAccount.update({
    where: { id: account.id },
    data: { currentBalance: { increment: delta } },
  });

  // Stamped at write time, not reconstructed later - every rail of money
  // movement funnels through this one function, so this is the single
  // chokepoint where "which day-close does this belong to" gets decided.
  const dayClose = await getOrOpenDayClose(tx, input.companyId, input.shopId, input.businessDate);

  return tx.shopAccountEntry.create({
    data: {
      companyId: input.companyId,
      accountId: account.id,
      direction: input.direction,
      amount: input.amount,
      balanceAfter: updated.currentBalance,
      source: input.source,
      paymentId: input.paymentId,
      expenseId: input.expenseId,
      transferId: input.transferId,
      businessDate: input.businessDate,
      dayCloseId: dayClose.id,
      recordedById: input.recordedById,
    },
  });
}
