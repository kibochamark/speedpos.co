import { ConflictException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { StockMovementReason } from 'generated/prisma/enums';

export interface PostMovementInput {
  companyId: string;
  shopId: string;
  productId: string;
  /** Signed: positive in, negative out. */
  quantity: number;
  reason: StockMovementReason;
  unitCost?: Prisma.Decimal;
  referenceType?: string;
  referenceId?: string;
  performedById: string;
  note?: string;
  businessDate: Date;
  stockUnitId?: string;
}

/**
 * The one place the ShopInventory <-> StockMovement invariant lives
 * (ShopInventory.quantityOnHand must always equal SUM(StockMovement.quantity)
 * per shop/product - see inventory.prisma's header comment). Every Inventory
 * write - receive, write-off, adjust, transfer - posts through this.
 *
 * Uses an atomic upsert-with-increment rather than read-then-write: computing
 * the new quantity client-side and writing it back is a lost-update race
 * under concurrent movements on the same shop/product. `upsert` with
 * `{ increment }` compiles to a single `INSERT ... ON CONFLICT DO UPDATE SET
 * quantityOnHand = quantityOnHand + $n`, which Postgres evaluates atomically
 * against the row's current value - no separate read needed, and the
 * negative-stock check below uses the real post-write value. Throwing here
 * rolls the whole caller's $transaction back, so a rejected movement never
 * partially lands.
 */
export async function postStockMovement(tx: Prisma.TransactionClient, input: PostMovementInput, allowNegativeStock: boolean) {
  const inventory = await tx.shopInventory.upsert({
    where: { shopId_productId: { shopId: input.shopId, productId: input.productId } },
    create: { shopId: input.shopId, productId: input.productId, quantityOnHand: input.quantity },
    update: { quantityOnHand: { increment: input.quantity }, version: { increment: 1 } },
  });

  if (inventory.quantityOnHand < 0 && !allowNegativeStock) {
    throw new ConflictException({
      code: 'INSUFFICIENT_STOCK',
      message: `Not enough stock on hand (would be ${inventory.quantityOnHand})`,
    });
  }

  const movement = await tx.stockMovement.create({
    data: {
      companyId: input.companyId,
      shopId: input.shopId,
      productId: input.productId,
      quantity: input.quantity,
      reason: input.reason,
      unitCost: input.unitCost,
      balanceAfter: inventory.quantityOnHand,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      performedById: input.performedById,
      note: input.note,
      businessDate: input.businessDate,
      stockUnitId: input.stockUnitId,
    },
  });

  return { movement, inventory };
}
