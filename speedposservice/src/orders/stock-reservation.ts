import { ConflictException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';

export interface ReserveStockInput {
  companyId: string;
  shopId: string;
  orderId: string;
  orderLineId: string;
  productId: string;
  quantity: number;
  expiresAt: Date;
}

/**
 * A reservation holds a *count* against ShopInventory.quantityReserved -
 * never a StockMovement, never the real ledger - so a cancelled or expired
 * cart leaves no trace. Same atomic-upsert shape as postStockMovement()
 * (src/inventory/stock-ledger.ts): the negative check reads the real
 * post-write value, no separate read-then-write race.
 */
export async function reserveStock(tx: Prisma.TransactionClient, input: ReserveStockInput, allowNegativeStock: boolean) {
  const inventory = await tx.shopInventory.upsert({
    where: { shopId_productId: { shopId: input.shopId, productId: input.productId } },
    create: { shopId: input.shopId, productId: input.productId, quantityReserved: input.quantity },
    update: { quantityReserved: { increment: input.quantity } },
  });

  const available = inventory.quantityOnHand - inventory.quantityReserved;
  if (available < 0 && !allowNegativeStock) {
    throw new ConflictException({ code: 'INSUFFICIENT_STOCK', message: `Not enough stock available (would be ${available})` });
  }

  return tx.stockReservation.create({
    data: {
      companyId: input.companyId,
      orderId: input.orderId,
      orderLineId: input.orderLineId,
      shopId: input.shopId,
      productId: input.productId,
      quantity: input.quantity,
      status: 'ACTIVE',
      expiresAt: input.expiresAt,
    },
  });
}

async function release(tx: Prisma.TransactionClient, reservation: { id: string; shopId: string; productId: string; quantity: number }, status: 'RELEASED' | 'CONSUMED') {
  await tx.stockReservation.update({ where: { id: reservation.id }, data: { status } });
  await tx.shopInventory.update({
    where: { shopId_productId: { shopId: reservation.shopId, productId: reservation.productId } },
    data: { quantityReserved: { decrement: reservation.quantity } },
  });
}

/** Releases the one active reservation on a specific line, if any - used when a line is removed. */
export async function releaseReservationForLine(tx: Prisma.TransactionClient, orderLineId: string) {
  const reservation = await tx.stockReservation.findFirst({ where: { orderLineId, status: 'ACTIVE' } });
  if (reservation) await release(tx, reservation, 'RELEASED');
}

/** Releases every active reservation on an order - used by cancel and by the lazy-expiry flip. */
export async function releaseAllReservationsForOrder(tx: Prisma.TransactionClient, orderId: string) {
  const reservations = await tx.stockReservation.findMany({ where: { orderId, status: 'ACTIVE' } });
  for (const reservation of reservations) {
    await release(tx, reservation, 'RELEASED');
  }
}

/** Consumes every active reservation on an order - called from Part 2's complete(), the moment stock actually leaves the ledger instead. */
export async function consumeAllReservationsForOrder(tx: Prisma.TransactionClient, orderId: string) {
  const reservations = await tx.stockReservation.findMany({ where: { orderId, status: 'ACTIVE' } });
  for (const reservation of reservations) {
    await release(tx, reservation, 'CONSUMED');
  }
}
