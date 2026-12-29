import { Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthClaims } from '../auth/claims.types';
import { shopScopeWhere } from '../shops/shop-scope';
import { ListPaymentsQueryDto } from './dto/list-payments.query.dto';

const PAYMENT_SELECT = {
  id: true,
  shopId: true,
  direction: true,
  method: true,
  amount: true,
  reference: true,
  confirmedById: true,
  confirmedAt: true,
  saleId: true,
  refundId: true,
  repaymentId: true,
  businessDate: true,
  recordedById: true,
  recordedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  createdAt: true,
} as const;

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** "All money that touched this shop today" is one query - the whole reason Payment is one table for sales, refunds and repayments alike. */
  async list(companyId: string, claims: AuthClaims, query: ListPaymentsQueryDto) {
    const where: Prisma.PaymentWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.saleId ? { saleId: query.saleId } : {}),
      ...(query.method ? { method: query.method } : {}),
      ...(query.from || query.to
        ? { businessDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({ where, select: PAYMENT_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.payment.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }
}
