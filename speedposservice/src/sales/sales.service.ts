import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthClaims } from '../auth/claims.types';
import { shopScopeWhere } from '../shops/shop-scope';
import { ListSalesQueryDto } from './dto/list-sales.query.dto';

const SALE_SELECT = {
  id: true,
  orderId: true,
  shopId: true,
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

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(companyId: string, claims: AuthClaims, query: ListSalesQueryDto) {
    const where: Prisma.SaleWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.soldById ? { soldById: query.soldById } : {}),
      ...(query.from || query.to
        ? { businessDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.sale.findMany({ where, select: SALE_SELECT, orderBy: { completedAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.sale.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const sale = await this.prisma.sale.findFirst({ where: { id, companyId, shop: shopScopeWhere(claims, companyId) }, select: SALE_SELECT });
    if (!sale) throw new NotFoundException('Sale not found');
    return sale;
  }

  /**
   * A receipt is purely a presentation of data that already exists the
   * moment complete() runs - no new model, no new side effect. Aggregates
   * what would otherwise take 3 separate calls: the company's
   * receiptHeader/Footer, the shop's own name/address, and the sale itself.
   */
  async receipt(companyId: string, claims: AuthClaims, id: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id, companyId, shop: shopScopeWhere(claims, companyId) },
      select: { ...SALE_SELECT, shop: { select: { name: true, address: true, phone: true } } },
    });
    if (!sale) throw new NotFoundException('Sale not found');

    const [company, settings] = await Promise.all([
      this.prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } }),
      this.prisma.companySettings.findUnique({
        where: { companyId },
        select: { receiptHeader: true, receiptFooter: true, primaryColor: true, secondaryColor: true, tertiaryColor: true, logoUrl: true },
      }),
    ]);

    const { shop, ...saleFields } = sale;
    return {
      companyName: company.name,
      receiptHeader: settings?.receiptHeader ?? null,
      receiptFooter: settings?.receiptFooter ?? null,
      branding: {
        primaryColor: settings?.primaryColor ?? null,
        secondaryColor: settings?.secondaryColor ?? null,
        tertiaryColor: settings?.tertiaryColor ?? null,
        logoUrl: settings?.logoUrl ?? null,
      },
      shop,
      sale: saleFields,
    };
  }
}
