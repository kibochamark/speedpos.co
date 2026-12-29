import { Prisma } from 'generated/prisma/client';

/**
 * Sale.saleNumber must be sequential and gap-free (cancelled/expired carts
 * never burn one - see orders.prisma's header comment). A Postgres advisory
 * lock scoped per company serializes allocation without a new counter
 * column: pg_advisory_xact_lock is transaction-scoped (auto-released on
 * commit/rollback), so two concurrent completions for the same company
 * queue up here rather than racing on the count.
 */
export async function allocateSaleNumber(tx: Prisma.TransactionClient, companyId: string): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${companyId}::text)::bigint)`;
  const count = await tx.sale.count({ where: { companyId } });
  return `SALE-${String(count + 1).padStart(6, '0')}`;
}
