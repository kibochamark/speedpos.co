import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { releaseAllReservationsForOrder } from './stock-reservation';

/**
 * AuditLog.userId is a soft reference (no Prisma relation, no FK) - see
 * audit.prisma's own comment - so a sentinel like this is safe to use for
 * anything the system does on its own, with no human caller behind it.
 */
export const SYSTEM_USER_ID = 'system:cart-expiry-sweep';

export interface ExpirableOrder {
  id: string;
  companyId: string;
  shopId: string;
}

/**
 * Flips one stale OPEN/PENDING order to EXPIRED and releases its
 * reservations - the one place this happens, called both lazily (the next
 * time a request touches that order - see OrdersService) and from the
 * periodic sweep (CartExpiryScheduler), so the two can never drift apart.
 */
export async function expireOrder(prisma: PrismaService, order: ExpirableOrder, userId: string, ip?: string) {
  await prisma.$transaction(async (tx) => {
    await releaseAllReservationsForOrder(tx, order.id);
    await tx.order.update({ where: { id: order.id }, data: { status: 'EXPIRED' } });
    await recordAudit(tx, {
      companyId: order.companyId,
      shopId: order.shopId,
      userId,
      action: 'order.expire',
      entityType: 'Order',
      entityId: order.id,
      after: { status: 'EXPIRED' },
      ipAddress: ip,
    });
  });
}

/** Every OPEN/PENDING order whose idle timer has already lapsed, across every company - what the periodic sweep acts on. */
export function findStaleOrders(prisma: PrismaService) {
  return prisma.order.findMany({
    where: { status: { in: ['OPEN', 'PENDING'] }, expiresAt: { lt: new Date() } },
    select: { id: true, companyId: true, shopId: true },
  });
}
