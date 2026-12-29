import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';

/**
 * Company-wide moving average cost, fed only by purchase receipts - never by
 * adjustments, write-offs or transfers (those snapshot the *current* average
 * onto their own StockMovement.unitCost for COGS valuation instead, one rule,
 * no special-casing per reason). Must run before postStockMovement() for the
 * same line, so `existingQty` reflects pre-receipt state.
 */
export async function applyMovingAverageCost(
  tx: Prisma.TransactionClient,
  productId: string,
  incomingQty: number,
  incomingUnitCost: Prisma.Decimal,
) {
  const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { averageCost: true } });
  const agg = await tx.shopInventory.aggregate({ where: { productId }, _sum: { quantityOnHand: true } });
  const existingQty = agg._sum.quantityOnHand ?? 0;
  const totalQty = existingQty + incomingQty;

  const newAverage =
    totalQty > 0 ? product.averageCost.mul(existingQty).add(incomingUnitCost.mul(incomingQty)).div(totalQty) : incomingUnitCost;

  await tx.product.update({ where: { id: productId }, data: { averageCost: newAverage } });
}

/** Guards every Inventory operation against a SERVICE (non-stockable) product. */
export function assertStockableProduct(product: { trackStock: boolean }) {
  if (!product.trackStock) {
    throw new BadRequestException('This product does not track stock');
  }
}
