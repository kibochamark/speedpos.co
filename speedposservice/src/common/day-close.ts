import { ConflictException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Lazy-create: the business day auto-opens on first money movement (or on
 * close(), for a shop with zero activity that day) - nobody has to click an
 * "open" button. Idempotent on the (shopId, businessDate) unique constraint,
 * so every caller can just call this unconditionally.
 */
export async function getOrOpenDayClose(tx: Prisma.TransactionClient, companyId: string, shopId: string, businessDate: Date) {
  return tx.dayClose.upsert({
    where: { shopId_businessDate: { shopId, businessDate } },
    create: { companyId, shopId, businessDate, status: 'OPEN' },
    update: {},
  });
}

/**
 * CompanySettings.requireDayCloseBeforeSales gate - called by every
 * money-moving service before its own transaction opens, same as any other
 * business-rule check. Off by default; when on, forces yesterday to be
 * squared before today trades.
 */
export async function assertNoOlderOpenDay(prisma: PrismaService, shopId: string, businessDate: Date, requireDayCloseBeforeSales: boolean) {
  if (!requireDayCloseBeforeSales) return;

  const olderOpen = await prisma.dayClose.findFirst({ where: { shopId, status: 'OPEN', businessDate: { lt: businessDate } } });
  if (olderOpen) {
    throw new ConflictException({
      code: 'DAY_NOT_CLOSED',
      message: `Day-close for ${olderOpen.businessDate.toISOString().slice(0, 10)} must be closed before new activity can be recorded`,
    });
  }
}
