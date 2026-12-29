import { Prisma } from 'generated/prisma/client';

export interface AuditEntry {
  companyId: string;
  shopId?: string;
  userId: string;
  /** Short, e.g. 'company.create', 'shop.update', 'product.delete' - same vocabulary as the permission keys. */
  action: string;
  entityType: string;
  entityId: string;
  before?: object;
  after?: object;
  ipAddress?: string;
}

/**
 * Writes one AuditLog row. Call this inside the same transaction as the
 * write it's recording, so a rollback never leaves an audit row describing
 * something that didn't happen. `userId` is the raw Better Auth id (a soft
 * reference, same as AuditLog.userId in the schema) - not a Membership id.
 */
export function recordAudit(tx: Prisma.TransactionClient, entry: AuditEntry) {
  return tx.auditLog.create({
    data: {
      companyId: entry.companyId,
      shopId: entry.shopId,
      userId: entry.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before as Prisma.InputJsonValue | undefined,
      after: entry.after as Prisma.InputJsonValue | undefined,
      ipAddress: entry.ipAddress,
    },
  });
}
