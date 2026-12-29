import { Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthClaims } from '../auth/claims.types';
import { shopScopeWhere } from '../shops/shop-scope';
import { ListCommissionEntriesQueryDto } from './dto/list-commission-entries.query.dto';

const COMMISSION_ENTRY_SELECT = {
  id: true,
  shopId: true,
  membershipId: true,
  membership: { select: { id: true, user: { select: { email: true, name: true } } } },
  saleId: true,
  saleLineId: true,
  refundId: true,
  type: true,
  basisAmount: true,
  rateType: true,
  rateValue: true,
  amount: true,
  status: true,
  businessDate: true,
  createdAt: true,
} as const;

@Injectable()
export class CommissionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Privacy guard: without commission.manage, the caller is force-scoped to
   * their own entries regardless of any membershipId they pass - a cashier
   * can see their own commission, never a colleague's.
   */
  async list(companyId: string, claims: AuthClaims, query: ListCommissionEntriesQueryDto) {
    const membershipId = claims.permissions.includes('commission.manage') ? query.membershipId : claims.membershipId!;

    const where: Prisma.CommissionEntryWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(membershipId ? { membershipId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? { businessDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.commissionEntry.findMany({ where, select: COMMISSION_ENTRY_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.commissionEntry.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }
}
