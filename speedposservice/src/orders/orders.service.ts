import { randomBytes } from 'crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { assertShopAccess } from '../shops/shop-access';
import { shopScopeWhere } from '../shops/shop-scope';
import type { AuthClaims } from '../auth/claims.types';
import { reserveStock, releaseReservationForLine, releaseAllReservationsForOrder, consumeAllReservationsForOrder } from './stock-reservation';
import { expireOrder } from './order-expiry';
import { resolveLineDiscount } from './discount-resolver';
import { postStockMovement } from '../inventory/stock-ledger';
import { postShopAccountEntry } from '../common/account-ledger';
import { postCustomerLedgerEntry } from '../common/customer-ledger';
import { assertNoOlderOpenDay, getOrOpenDayClose } from '../common/day-close';
import { allocateSaleNumber } from '../sales/sale-numbering';
import { CreateOrderDto } from './dto/create-order.dto';
import { AddOrderLineDto } from './dto/add-order-line.dto';
import { ListOrdersQueryDto } from './dto/list-orders.query.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CompleteOrderDto } from './dto/complete-order.dto';

const ORDER_SELECT = {
  id: true,
  shopId: true,
  orderNumber: true,
  customerId: true,
  label: true,
  status: true,
  subtotal: true,
  discountTotal: true,
  total: true,
  createdById: true,
  createdBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  lastModifiedById: true,
  lastActivityAt: true,
  expiresAt: true,
  version: true,
  cancelledById: true,
  cancelReason: true,
  cancelledAt: true,
  createdAt: true,
  lines: {
    select: {
      id: true,
      productId: true,
      product: { select: { id: true, sku: true, name: true } },
      quantity: true,
      unitPrice: true,
      discountAmount: true,
      discountRateId: true,
      discountApprovedById: true,
      lineTotal: true,
      isUpsell: true,
      soldById: true,
      createdAt: true,
    },
  },
} as const;

const SALE_SELECT = {
  id: true,
  orderId: true,
  saleNumber: true,
  customerId: true,
  type: true,
  subtotal: true,
  discountTotal: true,
  total: true,
  amountPaid: true,
  balanceDue: true,
  status: true,
  businessDate: true,
  soldById: true,
  soldBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  completedAt: true,
  lines: {
    select: {
      id: true,
      productId: true,
      productName: true,
      sku: true,
      quantity: true,
      unitPrice: true,
      discountAmount: true,
      lineTotal: true,
      unitCost: true,
      isUpsell: true,
      soldById: true,
      refundedQuantity: true,
    },
  },
  payments: {
    select: { id: true, method: true, amount: true, reference: true, confirmedById: true, confirmedAt: true },
  },
  commissionEntries: {
    select: { id: true, membershipId: true, saleLineId: true, type: true, basisAmount: true, rateType: true, rateValue: true, amount: true, status: true },
  },
} as const;

type OrderForExpiry = { id: string; shopId: string; status: string; expiresAt: Date };

const EDITABLE_STATUSES = ['OPEN', 'PENDING'];

function generateOrderNumber(): string {
  return `ORD-${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, claims: AuthClaims, dto: CreateOrderDto, ip?: string) {
    await assertShopAccess(this.prisma, claims, companyId, dto.shopId);

    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({ where: { id: dto.customerId, companyId } });
      if (!customer) throw new BadRequestException('Customer not found');
    }

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const cartHoldMinutes = settings?.cartHoldMinutes ?? 5;
    const membershipId = claims.membershipId!;

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          companyId,
          shopId: dto.shopId,
          customerId: dto.customerId,
          label: dto.label,
          orderNumber: generateOrderNumber(),
          status: 'OPEN',
          createdById: membershipId,
          lastModifiedById: membershipId,
          expiresAt: addMinutes(new Date(), cartHoldMinutes),
        },
        select: ORDER_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        shopId: dto.shopId,
        userId: claims.sub,
        action: 'order.create',
        entityType: 'Order',
        entityId: created.id,
        after: { shopId: dto.shopId, customerId: dto.customerId },
        ipAddress: ip,
      });

      return created;
    });
  }

  async list(companyId: string, claims: AuthClaims, query: ListOrdersQueryDto) {
    const where: Prisma.OrderWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.order.findMany({ where, select: ORDER_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.order.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string, ip?: string) {
    const order = await this.prisma.order.findFirst({ where: { id, companyId, shop: shopScopeWhere(claims, companyId) }, select: ORDER_SELECT });
    if (!order) throw new NotFoundException('Order not found');

    const expired = await this.maybeExpire(companyId, claims.sub, order, ip);
    if (!expired) return order;
    return this.prisma.order.findUniqueOrThrow({ where: { id }, select: ORDER_SELECT });
  }

  async addLine(companyId: string, claims: AuthClaims, orderId: string, dto: AddOrderLineDto, ip?: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, companyId } });
    if (!order) throw new NotFoundException('Order not found');
    await assertShopAccess(this.prisma, claims, companyId, order.shopId);
    await this.assertEditable(companyId, claims.sub, order, ip);

    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, companyId } });
    if (!product) throw new BadRequestException('Product not found');

    let soldById = dto.soldById;
    if (dto.isUpsell && !soldById) soldById = claims.membershipId!;
    if (soldById) {
      const membership = await this.prisma.membership.findFirst({ where: { id: soldById, companyId, isActive: true } });
      if (!membership) throw new BadRequestException('soldById is not a valid, active member of this company');
    }

    const unitPrice = dto.unitPrice !== undefined ? new Prisma.Decimal(dto.unitPrice) : product.sellingPrice;
    const lineSubtotal = unitPrice.mul(dto.quantity);

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const discountOverrideEnabled = settings?.discountOverrideEnabled ?? true;
    const allowNegativeStock = settings?.allowNegativeStock ?? false;

    const discount = await resolveLineDiscount(this.prisma, {
      companyId,
      discountRateId: dto.discountRateId,
      discountAmount: dto.discountAmount,
      lineSubtotal,
      callerPermissions: claims.permissions,
      callerMembershipId: claims.membershipId!,
      discountOverrideEnabled,
    });

    const lineTotal = lineSubtotal.sub(discount.discountAmount);
    const newExpiresAt = this.nextExpiry(order.status, settings);

    return this.prisma.$transaction(async (tx) => {
      const line = await tx.orderLine.create({
        data: {
          orderId,
          productId: dto.productId,
          quantity: dto.quantity,
          unitPrice,
          discountAmount: discount.discountAmount,
          discountRateId: discount.discountRateId,
          discountApprovedById: discount.discountApprovedById,
          lineTotal,
          isUpsell: dto.isUpsell ?? false,
          soldById,
        },
      });

      if (product.trackStock) {
        await reserveStock(
          tx,
          { companyId, shopId: order.shopId, orderId, orderLineId: line.id, productId: dto.productId, quantity: dto.quantity, expiresAt: newExpiresAt },
          allowNegativeStock,
        );
      }

      const updatedOrder = await this.recomputeTotals(tx, orderId, claims.membershipId!, newExpiresAt);

      await recordAudit(tx, {
        companyId,
        shopId: order.shopId,
        userId: claims.sub,
        action: 'order.line.add',
        entityType: 'OrderLine',
        entityId: line.id,
        after: { productId: dto.productId, quantity: dto.quantity, isUpsell: dto.isUpsell ?? false },
        ipAddress: ip,
      });

      return updatedOrder;
    });
  }

  async removeLine(companyId: string, claims: AuthClaims, orderId: string, lineId: string, ip?: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, companyId } });
    if (!order) throw new NotFoundException('Order not found');
    await assertShopAccess(this.prisma, claims, companyId, order.shopId);
    await this.assertEditable(companyId, claims.sub, order, ip);

    const line = await this.prisma.orderLine.findFirst({ where: { id: lineId, orderId } });
    if (!line) throw new NotFoundException('Order line not found');

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const newExpiresAt = this.nextExpiry(order.status, settings);

    return this.prisma.$transaction(async (tx) => {
      await releaseReservationForLine(tx, lineId);
      await tx.orderLine.delete({ where: { id: lineId } });
      const updatedOrder = await this.recomputeTotals(tx, orderId, claims.membershipId!, newExpiresAt);

      await recordAudit(tx, {
        companyId,
        shopId: order.shopId,
        userId: claims.sub,
        action: 'order.line.remove',
        entityType: 'OrderLine',
        entityId: lineId,
        before: { productId: line.productId, quantity: line.quantity },
        ipAddress: ip,
      });

      return updatedOrder;
    });
  }

  async park(companyId: string, claims: AuthClaims, orderId: string, ip?: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, companyId } });
    if (!order) throw new NotFoundException('Order not found');
    await assertShopAccess(this.prisma, claims, companyId, order.shopId);

    if (await this.maybeExpire(companyId, claims.sub, order, ip)) {
      throw new ConflictException({ code: 'ORDER_EXPIRED', message: 'This order has expired - reopen it first' });
    }
    if (order.status !== 'OPEN') {
      throw new ConflictException({ code: 'NOT_OPEN', message: `This order is ${order.status}, not OPEN` });
    }

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const pendingHoldMinutes = settings?.pendingHoldMinutes ?? 30;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: 'PENDING',
          expiresAt: addMinutes(new Date(), pendingHoldMinutes),
          lastActivityAt: new Date(),
          lastModifiedById: claims.membershipId!,
          version: { increment: 1 },
        },
        select: ORDER_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        shopId: order.shopId,
        userId: claims.sub,
        action: 'order.park',
        entityType: 'Order',
        entityId: orderId,
        after: { status: 'PENDING' },
        ipAddress: ip,
      });

      return updated;
    });
  }

  async reopen(companyId: string, claims: AuthClaims, orderId: string, ip?: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, companyId }, include: { lines: true } });
    if (!order) throw new NotFoundException('Order not found');
    await assertShopAccess(this.prisma, claims, companyId, order.shopId);

    if (order.status !== 'EXPIRED') {
      throw new ConflictException({ code: 'NOT_EXPIRED', message: `This order is ${order.status}, not EXPIRED` });
    }

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const newExpiresAt = addMinutes(new Date(), settings?.cartHoldMinutes ?? 5);

    const products = await this.prisma.product.findMany({ where: { id: { in: order.lines.map((l) => l.productId) } } });
    const productsById = new Map(products.map((p) => [p.id, p]));

    return this.prisma.$transaction(async (tx) => {
      for (const line of order.lines) {
        const product = productsById.get(line.productId)!;
        if (product.trackStock) {
          await reserveStock(
            tx,
            { companyId, shopId: order.shopId, orderId, orderLineId: line.id, productId: line.productId, quantity: line.quantity, expiresAt: newExpiresAt },
            allowNegativeStock,
          );
        }
      }

      const updated = await tx.order.update({
        where: { id: orderId },
        data: { status: 'OPEN', expiresAt: newExpiresAt, lastActivityAt: new Date(), lastModifiedById: claims.membershipId!, version: { increment: 1 } },
        select: ORDER_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        shopId: order.shopId,
        userId: claims.sub,
        action: 'order.reopen',
        entityType: 'Order',
        entityId: orderId,
        after: { status: 'OPEN' },
        ipAddress: ip,
      });

      return updated;
    });
  }

  async cancel(companyId: string, claims: AuthClaims, orderId: string, dto: CancelOrderDto, ip?: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, companyId } });
    if (!order) throw new NotFoundException('Order not found');
    await assertShopAccess(this.prisma, claims, companyId, order.shopId);

    if (!EDITABLE_STATUSES.includes(order.status)) {
      throw new ConflictException({ code: 'ORDER_NOT_EDITABLE', message: `This order is ${order.status}, not OPEN or PENDING` });
    }

    return this.prisma.$transaction(async (tx) => {
      await releaseAllReservationsForOrder(tx, orderId);
      const updated = await tx.order.update({
        where: { id: orderId },
        data: { status: 'CANCELLED', cancelledById: claims.membershipId!, cancelReason: dto.reason, cancelledAt: new Date() },
        select: ORDER_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        shopId: order.shopId,
        userId: claims.sub,
        action: 'order.cancel',
        entityType: 'Order',
        entityId: orderId,
        after: { status: 'CANCELLED', reason: dto.reason },
        ipAddress: ip,
      });

      return updated;
    });
  }

  /**
   * The one transaction where everything actually happens: the Sale is
   * born, stock really leaves the ledger (reservations were only ever a
   * count held against it), money lands in a real ShopAccount, and any
   * upsold line earns commission - only if this company has that switched
   * on. Everything above this point (the whole cart) was reversible;
   * nothing past this line is.
   */
  async complete(companyId: string, claims: AuthClaims, orderId: string, dto: CompleteOrderDto, ip?: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, companyId }, include: { lines: true } });
    if (!order) throw new NotFoundException('Order not found');
    await assertShopAccess(this.prisma, claims, companyId, order.shopId);
    await this.assertEditable(companyId, claims.sub, order, ip);

    if (order.lines.length === 0) {
      throw new BadRequestException('Cannot complete an order with no lines');
    }

    for (const payment of dto.payments) {
      if (payment.method === 'MPESA' && !payment.reference) {
        throw new BadRequestException('reference is required for MPESA payments');
      }
    }

    const paymentsTotal = dto.payments.reduce((sum, p) => sum.add(new Prisma.Decimal(p.amount)), new Prisma.Decimal(0));
    if (!paymentsTotal.equals(order.total)) {
      throw new BadRequestException(`Payment total (${paymentsTotal}) does not match order total (${order.total})`);
    }

    // The CREDIT leg doesn't touch a till - it goes onto the customer's own
    // ledger, so it needs a credit customer attached and a limit check
    // *before* the transaction opens (credit.manage overrides the limit,
    // same shape as discount.override beating a policy's value).
    const creditTotal = dto.payments
      .filter((p) => p.method === 'CREDIT')
      .reduce((sum, p) => sum.add(new Prisma.Decimal(p.amount)), new Prisma.Decimal(0));

    if (creditTotal.gt(0)) {
      if (!order.customerId) {
        throw new BadRequestException('A customer must be attached to the order for a CREDIT payment');
      }
      const customer = await this.prisma.customer.findFirst({ where: { id: order.customerId, companyId } });
      if (!customer?.isCreditCustomer) {
        throw new BadRequestException('This customer is not a credit customer');
      }
      const account = await this.prisma.customerAccount.findUniqueOrThrow({ where: { customerId: customer.id } });
      const projectedBalance = account.balance.add(creditTotal);
      if (projectedBalance.gt(customer.creditLimit) && !claims.permissions.includes('credit.manage')) {
        throw new ConflictException({
          code: 'CREDIT_LIMIT_EXCEEDED',
          message: `This would put the customer at ${projectedBalance}, over their limit of ${customer.creditLimit}`,
        });
      }
    }

    const products = await this.prisma.product.findMany({ where: { id: { in: order.lines.map((l) => l.productId) } } });
    const productsById = new Map(products.map((p) => [p.id, p]));

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const commissionOnUpsellEnabled = settings?.commissionOnUpsellEnabled ?? true;
    const defaultCommissionRate = settings?.defaultCommissionRate ?? new Prisma.Decimal(0);
    const soldById = claims.membershipId!;
    const businessDate = new Date();

    await assertNoOlderOpenDay(this.prisma, order.shopId, businessDate, settings?.requireDayCloseBeforeSales ?? false);

    const sale = await this.prisma.$transaction(async (tx) => {
      const saleNumber = await allocateSaleNumber(tx, companyId);
      const dayClose = await getOrOpenDayClose(tx, companyId, order.shopId, businessDate);

      const createdSale = await tx.sale.create({
        data: {
          orderId,
          companyId,
          shopId: order.shopId,
          saleNumber,
          customerId: order.customerId,
          type: creditTotal.gt(0) ? 'CREDIT' : 'NORMAL',
          dayCloseId: dayClose.id,
          subtotal: order.subtotal,
          discountTotal: order.discountTotal,
          total: order.total,
          amountPaid: paymentsTotal.sub(creditTotal),
          balanceDue: creditTotal,
          status: 'COMPLETED',
          businessDate,
          soldById,
        },
      });

      const saleLines: { id: string; productId: string; isUpsell: boolean; soldById: string | null; lineTotal: Prisma.Decimal }[] = [];

      for (const line of order.lines) {
        const product = productsById.get(line.productId)!;

        const saleLine = await tx.saleLine.create({
          data: {
            saleId: createdSale.id,
            productId: line.productId,
            productName: product.name,
            sku: product.sku,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            discountAmount: line.discountAmount,
            lineTotal: line.lineTotal,
            unitCost: product.averageCost,
            isUpsell: line.isUpsell,
            soldById: line.soldById,
          },
        });
        saleLines.push({ id: saleLine.id, productId: line.productId, isUpsell: line.isUpsell, soldById: line.soldById, lineTotal: line.lineTotal });

        if (!product.trackStock) continue;

        if (product.isSerialTracked) {
          const units = await tx.stockUnit.findMany({
            where: { productId: line.productId, shopId: order.shopId, status: 'IN_STOCK' },
            take: line.quantity,
          });
          if (units.length < line.quantity) {
            throw new ConflictException({ code: 'INSUFFICIENT_STOCK', message: `Not enough ${product.name} units in stock to complete this sale` });
          }
          for (const unit of units) {
            await tx.stockUnit.update({ where: { id: unit.id }, data: { status: 'SOLD', saleLineId: saleLine.id } });
            await postStockMovement(
              tx,
              {
                companyId,
                shopId: order.shopId,
                productId: line.productId,
                quantity: -1,
                reason: 'SALE',
                unitCost: product.averageCost,
                referenceType: 'Sale',
                referenceId: createdSale.id,
                performedById: soldById,
                businessDate,
                stockUnitId: unit.id,
              },
              allowNegativeStock,
            );
          }
        } else {
          await postStockMovement(
            tx,
            {
              companyId,
              shopId: order.shopId,
              productId: line.productId,
              quantity: -line.quantity,
              reason: 'SALE',
              unitCost: product.averageCost,
              referenceType: 'Sale',
              referenceId: createdSale.id,
              performedById: soldById,
              businessDate,
            },
            allowNegativeStock,
          );
        }
      }

      // Reservations only ever held a count against quantityReserved - now
      // that real movements have been posted, release that hold for good.
      await consumeAllReservationsForOrder(tx, orderId);

      for (const payment of dto.payments) {
        const amount = new Prisma.Decimal(payment.amount);
        const isMpesa = payment.method === 'MPESA';

        const createdPayment = await tx.payment.create({
          data: {
            companyId,
            shopId: order.shopId,
            direction: 'IN',
            method: payment.method,
            amount,
            reference: payment.reference,
            confirmedById: isMpesa ? soldById : undefined,
            confirmedAt: isMpesa ? new Date() : undefined,
            saleId: createdSale.id,
            businessDate,
            recordedById: soldById,
          },
        });

        if (payment.method === 'CREDIT') {
          await postCustomerLedgerEntry(tx, {
            customerId: order.customerId!,
            entryType: 'CREDIT_SALE',
            debit: amount,
            saleId: createdSale.id,
            note: `Sale ${saleNumber}`,
            recordedById: soldById,
            businessDate,
          });
        } else {
          await postShopAccountEntry(tx, {
            companyId,
            shopId: order.shopId,
            rail: payment.method,
            direction: 'IN',
            amount,
            source: 'SALE_PAYMENT',
            paymentId: createdPayment.id,
            businessDate,
            recordedById: soldById,
          });
        }
      }

      if (commissionOnUpsellEnabled) {
        for (const saleLine of saleLines) {
          if (!saleLine.isUpsell) continue;

          const product = productsById.get(saleLine.productId)!;
          const rateType = product.commissionType ?? 'PERCENT';
          const rateValue = product.commissionRate ?? defaultCommissionRate;
          const amount = rateType === 'PERCENT' ? saleLine.lineTotal.mul(rateValue).div(100) : rateValue;

          await tx.commissionEntry.create({
            data: {
              companyId,
              shopId: order.shopId,
              membershipId: saleLine.soldById ?? soldById,
              saleId: createdSale.id,
              saleLineId: saleLine.id,
              type: 'ACCRUAL',
              basisAmount: saleLine.lineTotal,
              rateType,
              rateValue,
              amount,
              status: 'ACCRUED',
              businessDate,
            },
          });
        }
      }

      await tx.order.update({ where: { id: orderId }, data: { status: 'COMPLETED' } });

      await recordAudit(tx, {
        companyId,
        shopId: order.shopId,
        userId: claims.sub,
        action: 'order.complete',
        entityType: 'Sale',
        entityId: createdSale.id,
        after: { saleNumber, total: order.total.toString(), payments: dto.payments },
        ipAddress: ip,
      });

      return tx.sale.findUniqueOrThrow({ where: { id: createdSale.id }, select: SALE_SELECT });
    });

    return sale;
  }

  private nextExpiry(status: string, settings: { cartHoldMinutes: number; pendingHoldMinutes: number } | null): Date {
    const minutes = status === 'PENDING' ? (settings?.pendingHoldMinutes ?? 30) : (settings?.cartHoldMinutes ?? 5);
    return addMinutes(new Date(), minutes);
  }

  private async assertEditable(companyId: string, userId: string, order: OrderForExpiry, ip?: string) {
    if (await this.maybeExpire(companyId, userId, order, ip)) {
      throw new ConflictException({ code: 'ORDER_EXPIRED', message: 'This order has expired - reopen it first' });
    }
    if (!EDITABLE_STATUSES.includes(order.status)) {
      throw new ConflictException({ code: 'ORDER_NOT_EDITABLE', message: `This order is ${order.status}, not OPEN or PENDING` });
    }
  }

  /**
   * Lazy expiry: the periodic sweep (CartExpiryScheduler) catches a cart
   * nobody ever comes back to, but a request that touches it first still
   * flips it right then rather than waiting for the sweep - same shared
   * expireOrder() either way, so the two can never disagree.
   */
  private async maybeExpire(companyId: string, userId: string, order: OrderForExpiry, ip?: string): Promise<boolean> {
    if (!EDITABLE_STATUSES.includes(order.status) || order.expiresAt >= new Date()) return false;

    await expireOrder(this.prisma, { id: order.id, companyId, shopId: order.shopId }, userId, ip);
    return true;
  }

  private async recomputeTotals(tx: Prisma.TransactionClient, orderId: string, membershipId: string, newExpiresAt: Date) {
    const lines = await tx.orderLine.findMany({ where: { orderId }, select: { unitPrice: true, quantity: true, discountAmount: true } });
    const subtotal = lines.reduce((sum, l) => sum.add(l.unitPrice.mul(l.quantity)), new Prisma.Decimal(0));
    const discountTotal = lines.reduce((sum, l) => sum.add(l.discountAmount), new Prisma.Decimal(0));
    const total = subtotal.sub(discountTotal);

    return tx.order.update({
      where: { id: orderId },
      data: { subtotal, discountTotal, total, lastModifiedById: membershipId, lastActivityAt: new Date(), expiresAt: newExpiresAt, version: { increment: 1 } },
      select: ORDER_SELECT,
    });
  }
}
