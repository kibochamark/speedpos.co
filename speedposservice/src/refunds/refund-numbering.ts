import { Prisma } from 'generated/prisma/client';

/** Same advisory-lock pattern as sale-numbering.ts, but a distinct lock key so refunds and sale completions never serialize against each other. */
export async function allocateRefundNumber(tx: Prisma.TransactionClient, companyId: string): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${companyId}::text || ':refund')::bigint)`;
  const count = await tx.refund.count({ where: { companyId } });
  return `REFUND-${String(count + 1).padStart(6, '0')}`;
}
