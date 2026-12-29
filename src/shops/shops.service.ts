import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import type { AuthClaims } from '../auth/claims.types';
import { createShopWithAccounts } from './shop-provisioning';
import { shopScopeWhere } from './shop-scope';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { ListShopsQueryDto } from './dto/list-shops.query.dto';

@Injectable()
export class ShopsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateShopDto, userId: string, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const shop = await createShopWithAccounts(tx, { companyId, ...dto });
      await recordAudit(tx, {
        companyId,
        shopId: shop.id,
        userId,
        action: 'shop.create',
        entityType: 'Shop',
        entityId: shop.id,
        after: shop,
        ipAddress: ip,
      });
      return shop;
    });
  }

  async list(companyId: string, claims: AuthClaims, query: ListShopsQueryDto) {
    // A deactivated shop is the company's own decision (closing a branch) -
    // hidden from regular staff by default, but still reachable by whoever
    // can reactivate it. Default (no isActive param) is active-only for
    // everyone, matching Products/Suppliers; seeing the deactivated set is
    // an explicit opt-in gated behind shop.manage.
    if (query.isActive === false && !claims.permissions.includes('shop.manage')) {
      throw new ForbiddenException('Missing permission(s): shop.manage');
    }

    const where = {
      ...shopScopeWhere(claims, companyId),
      isActive: query.isActive ?? true,
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.shop.findMany({
        where,
        include: { accounts: { select: { id: true, rail: true, name: true, currentBalance: true } } },
        orderBy: { name: 'asc' },
        skip: query.skip,
        take: query.take,
      }),
      this.prisma.shop.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const shop = await this.prisma.shop.findFirst({
      where: { id, ...shopScopeWhere(claims, companyId) },
      include: { accounts: { select: { id: true, rail: true, name: true, currentBalance: true } } },
    });
    if (!shop) throw new NotFoundException('Shop not found');

    // Same rule as list(): a deactivated shop is invisible to anyone who
    // can't reactivate it - indistinguishable from "doesn't exist", not a
    // 403, so it doesn't leak that a deactivated shop exists at all.
    if (!shop.isActive && !claims.permissions.includes('shop.manage')) {
      throw new NotFoundException('Shop not found');
    }

    return shop;
  }

  async update(companyId: string, id: string, dto: UpdateShopDto, userId: string, ip?: string) {
    // Company-wide, not scope-restricted - shop.manage administers which
    // shops exist, independent of day-to-day MembershipShop scope.
    const before = await this.prisma.shop.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException('Shop not found');

    return this.prisma.$transaction(async (tx) => {
      const shop = await tx.shop.update({ where: { id }, data: dto });
      await recordAudit(tx, {
        companyId,
        shopId: shop.id,
        userId,
        action: 'shop.update',
        entityType: 'Shop',
        entityId: shop.id,
        before,
        after: shop,
        ipAddress: ip,
      });
      return shop;
    });
  }
}
