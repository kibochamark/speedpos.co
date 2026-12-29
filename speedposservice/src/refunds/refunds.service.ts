import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { postStockMovement } from '../inventory/stock-ledger';
import { postShopAccountEntry } from '../common/account-ledger';
import { postCustomerLedgerEntry } from '../common/customer-ledger';
import { assertNoOlderOpenDay } from '../common/day-close';
import { allocateRefundNumber } from './refund-numbering';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { shopScopeWhere } from '../shops/shop-scope';
import { CreateRefundDto } from './dto/create-refund.dto';
import { ListRefundsQueryDto } from './dto/list-refunds.query.dto';

const REFUND_SELECT = {
  id: true,
  saleId: true,
  shopId: true,
  refundNumber: true,
  computedLineValue: true,
  agreedAmount: true,
  variance: true,
  reason: true,
  approvedById: true,
  approvedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  processedById: true,
  processedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  status: true,
  businessDate: true,
  createdAt: true,
  items: {
    select: { id: true, saleLineId: true, productId: true, quantity: true, disposition: true, unitValue: true, stockUnitId: true },
  },
  payments: { select: { id: true, method: true, amount: true, reference: true } },
} as const;

@Injectable()
export class RefundsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Goods and money are deliberately decoupled: computedLineValue (what the
   * returned lines were actually worth) vs agreedAmount (what was really
   * handed back or forgiven) - the gap is `variance`, reported, never
   * silently absorbed. One person (refund.create) both approves and
   * processes - same self-approval precedent as stock adjustments.
   */
  async create(companyId: string, claims: AuthClaims, dto: CreateRefundDto, ip?: string) {
    const sale = await this.prisma.sale.findFirst({ where: { id: dto.saleId, companyId }, include: { lines: true } });
    if (!sale) throw new NotFoundException('Sale not found');
    await assertShopAccess(this.prisma, claims, companyId, sale.shopId);

    if (sale.status === 'FULLY_REFUNDED') {
      throw new ConflictException({ code: 'SALE_FULLY_REFUNDED', message: 'This sale has already been fully refunded' });
    }

    const saleLinesById = new Map(sale.lines.map((l) => [l.id, l]));
    const products = await this.prisma.product.findMany({ where: { id: { in: sale.lines.map((l) => l.productId) } } });
    const productsById = new Map(products.map((p) => [p.id, p]));

    let computedLineValue = new Prisma.Decimal(0);
    for (const item of dto.items) {
      const line = saleLinesById.get(item.saleLineId);
      if (!line) throw new BadRequestException(`Sale line ${item.saleLineId} does not belong to this sale`);
      if (line.refundedQuantity + item.quantity > line.quantity) {
        throw new ConflictException({
          code: 'OVER_REFUND',
          message: `Refunding ${item.quantity} of "${line.productName}" would exceed what was sold (${line.quantity}, ${line.refundedQuantity} already refunded)`,
        });
      }

      const product = productsById.get(line.productId)!;
      if (product.isSerialTracked && !item.stockUnitId) {
        throw new BadRequestException(`stockUnitId is required for a serial-tracked product (sale line ${item.saleLineId})`);
      }
      if (product.isSerialTracked && item.quantity !== 1) {
        throw new BadRequestException('A serial-tracked refund item must have quantity 1 - submit one item per unit returned');
      }

      const perUnitValue = line.lineTotal.div(line.quantity);
      computedLineValue = computedLineValue.add(perUnitValue.mul(item.quantity));
    }

    const agreedAmount = new Prisma.Decimal(dto.agreedAmount);
    const variance = agreedAmount.sub(computedLineValue);

    const isCreditSale = sale.type === 'CREDIT';
    if (isCreditSale) {
      if (dto.payments && dto.payments.length > 0) {
        throw new BadRequestException('A credit sale refund adjusts the customer ledger - omit payments');
      }
      if (!sale.customerId) throw new ConflictException({ code: 'NO_CUSTOMER', message: 'This credit sale has no customer attached' });
    } else {
      const paymentsTotal = (dto.payments ?? []).reduce((sum, p) => sum.add(new Prisma.Decimal(p.amount)), new Prisma.Decimal(0));
      if (!paymentsTotal.equals(agreedAmount)) {
        throw new BadRequestException(`Payment total (${paymentsTotal}) does not match agreedAmount (${agreedAmount})`);
      }
      for (const payment of dto.payments ?? []) {
        if (payment.method === 'MPESA' && !payment.reference) {
          throw new BadRequestException('reference is required for MPESA payments');
        }
      }
    }

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const clawbackOnRefund = settings?.commissionClawbackOnRefund ?? true;
    const businessDate = new Date();
    const performedById = claims.membershipId!;

    await assertNoOlderOpenDay(this.prisma, sale.shopId, businessDate, settings?.requireDayCloseBeforeSales ?? false);

    const refund = await this.prisma.$transaction(async (tx) => {
      const refundNumber = await allocateRefundNumber(tx, companyId);

      const createdRefund = await tx.refund.create({
        data: {
          saleId: dto.saleId,
          companyId,
          shopId: sale.shopId,
          refundNumber,
          computedLineValue,
          agreedAmount,
          variance,
          reason: dto.reason,
          approvedById: performedById,
          processedById: performedById,
          status: 'COMPLETED',
          businessDate,
        },
      });

      for (const item of dto.items) {
        const line = saleLinesById.get(item.saleLineId)!;
        const product = productsById.get(line.productId)!;
        const perUnitValue = line.lineTotal.div(line.quantity);

        await tx.refundItem.create({
          data: {
            refundId: createdRefund.id,
            saleLineId: item.saleLineId,
            productId: line.productId,
            quantity: item.quantity,
            disposition: item.disposition,
            unitValue: perUnitValue,
            stockUnitId: item.stockUnitId,
          },
        });

        await tx.saleLine.update({ where: { id: item.saleLineId }, data: { refundedQuantity: { increment: item.quantity } } });

        if (product.trackStock) {
          if (product.isSerialTracked) {
            const unit = await tx.stockUnit.findFirst({ where: { id: item.stockUnitId, productId: line.productId, saleLineId: item.saleLineId } });
            if (!unit) throw new BadRequestException(`Stock unit ${item.stockUnitId} was not sold on this sale line`);

            await postStockMovement(
              tx,
              { companyId, shopId: sale.shopId, productId: line.productId, quantity: 1, reason: 'REFUND_RETURN_IN', unitCost: product.averageCost, referenceType: 'Refund', referenceId: createdRefund.id, performedById, businessDate, stockUnitId: unit.id },
              allowNegativeStock,
            );

            if (item.disposition === 'RESTOCK') {
              await tx.stockUnit.update({ where: { id: unit.id }, data: { status: 'IN_STOCK' } });
            } else {
              await postStockMovement(
                tx,
                { companyId, shopId: sale.shopId, productId: line.productId, quantity: -1, reason: 'REFUND_WRITE_OFF', unitCost: product.averageCost, referenceType: 'Refund', referenceId: createdRefund.id, performedById, businessDate, stockUnitId: unit.id },
                allowNegativeStock,
              );
              await tx.stockUnit.update({ where: { id: unit.id }, data: { status: 'WRITTEN_OFF' } });
            }
          } else {
            await postStockMovement(
              tx,
              { companyId, shopId: sale.shopId, productId: line.productId, quantity: item.quantity, reason: 'REFUND_RETURN_IN', unitCost: product.averageCost, referenceType: 'Refund', referenceId: createdRefund.id, performedById, businessDate },
              allowNegativeStock,
            );
            if (item.disposition === 'WRITE_OFF') {
              await postStockMovement(
                tx,
                { companyId, shopId: sale.shopId, productId: line.productId, quantity: -item.quantity, reason: 'REFUND_WRITE_OFF', unitCost: product.averageCost, referenceType: 'Refund', referenceId: createdRefund.id, performedById, businessDate },
                allowNegativeStock,
              );
            }
          }
        }
      }

      if (isCreditSale) {
        await postCustomerLedgerEntry(tx, {
          customerId: sale.customerId!,
          entryType: 'REFUND_CREDIT',
          credit: agreedAmount,
          saleId: sale.id,
          note: `Refund ${refundNumber}`,
          recordedById: performedById,
          businessDate,
        });
        const newBalanceDue = Prisma.Decimal.max(sale.balanceDue.sub(agreedAmount), 0);
        await tx.sale.update({ where: { id: sale.id }, data: { balanceDue: newBalanceDue } });
      } else {
        for (const payment of dto.payments ?? []) {
          const amount = new Prisma.Decimal(payment.amount);
          const isMpesa = payment.method === 'MPESA';

          const createdPayment = await tx.payment.create({
            data: {
              companyId,
              shopId: sale.shopId,
              direction: 'OUT',
              method: payment.method,
              amount,
              reference: payment.reference,
              confirmedById: isMpesa ? performedById : undefined,
              confirmedAt: isMpesa ? new Date() : undefined,
              refundId: createdRefund.id,
              businessDate,
              recordedById: performedById,
            },
          });

          await postShopAccountEntry(tx, {
            companyId,
            shopId: sale.shopId,
            rail: payment.method,
            direction: 'OUT',
            amount,
            source: 'REFUND',
            paymentId: createdPayment.id,
            businessDate,
            recordedById: performedById,
          });
        }
      }

      if (clawbackOnRefund) {
        for (const item of dto.items) {
          const line = saleLinesById.get(item.saleLineId)!;
          const accrual = await tx.commissionEntry.findFirst({ where: { saleLineId: item.saleLineId, type: 'ACCRUAL' } });
          if (!accrual) continue;

          const proration = new Prisma.Decimal(item.quantity).div(line.quantity);
          await tx.commissionEntry.create({
            data: {
              companyId,
              shopId: sale.shopId,
              membershipId: accrual.membershipId,
              saleId: sale.id,
              saleLineId: item.saleLineId,
              refundId: createdRefund.id,
              type: 'CLAWBACK',
              basisAmount: accrual.basisAmount.mul(proration).negated(),
              rateType: accrual.rateType,
              rateValue: accrual.rateValue,
              amount: accrual.amount.mul(proration).negated(),
              status: 'ACCRUED',
              businessDate,
            },
          });
        }
      }

      const updatedLines = await tx.saleLine.findMany({ where: { saleId: sale.id }, select: { quantity: true, refundedQuantity: true } });
      const fullyRefunded = updatedLines.every((l) => l.refundedQuantity >= l.quantity);
      await tx.sale.update({ where: { id: sale.id }, data: { status: fullyRefunded ? 'FULLY_REFUNDED' : 'PARTIALLY_REFUNDED' } });

      await recordAudit(tx, {
        companyId,
        shopId: sale.shopId,
        userId: claims.sub,
        action: 'refund.create',
        entityType: 'Refund',
        entityId: createdRefund.id,
        after: { saleId: dto.saleId, agreedAmount: agreedAmount.toString(), items: dto.items, reason: dto.reason },
        ipAddress: ip,
      });

      return tx.refund.findUniqueOrThrow({ where: { id: createdRefund.id }, select: REFUND_SELECT });
    });

    return refund;
  }

  async list(companyId: string, claims: AuthClaims, query: ListRefundsQueryDto) {
    const where: Prisma.RefundWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.saleId ? { saleId: query.saleId } : {}),
      ...(query.from || query.to
        ? { businessDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.refund.findMany({ where, select: REFUND_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.refund.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const refund = await this.prisma.refund.findFirst({ where: { id, companyId, shop: shopScopeWhere(claims, companyId) }, select: REFUND_SELECT });
    if (!refund) throw new NotFoundException('Refund not found');
    return refund;
  }
}
