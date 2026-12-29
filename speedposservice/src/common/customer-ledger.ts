import { Prisma } from 'generated/prisma/client';
import { CustomerLedgerEntryType } from 'generated/prisma/enums';

export interface PostCustomerLedgerEntryInput {
  customerId: string;
  entryType: CustomerLedgerEntryType;
  debit?: Prisma.Decimal;
  credit?: Prisma.Decimal;
  saleId?: string;
  repaymentId?: string;
  note?: string;
  recordedById: string;
  businessDate: Date;
}

/** Mirrors account-ledger.ts for the customer's own book - CustomerAccount.balance is never edited directly, only moved by posting an entry. Positive balance = customer owes the shop. */
export async function postCustomerLedgerEntry(tx: Prisma.TransactionClient, input: PostCustomerLedgerEntryInput) {
  const debit = input.debit ?? new Prisma.Decimal(0);
  const credit = input.credit ?? new Prisma.Decimal(0);

  const account = await tx.customerAccount.findUniqueOrThrow({ where: { customerId: input.customerId } });
  const delta = debit.sub(credit);
  const updated = await tx.customerAccount.update({ where: { id: account.id }, data: { balance: { increment: delta } } });

  return tx.customerLedgerEntry.create({
    data: {
      accountId: account.id,
      entryType: input.entryType,
      debit,
      credit,
      balanceAfter: updated.balance,
      saleId: input.saleId,
      repaymentId: input.repaymentId,
      note: input.note,
      recordedById: input.recordedById,
      businessDate: input.businessDate,
    },
  });
}
