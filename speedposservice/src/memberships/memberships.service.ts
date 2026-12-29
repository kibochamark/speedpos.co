import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { assertCanGrantRole } from '../common/role-grant';
import type { AuthClaims } from '../auth/claims.types';
import { ListMembershipsQueryDto } from './dto/list-memberships.query.dto';
import { UpdateMembershipDto } from './dto/update-membership.dto';
import { SetPermissionOverrideDto } from './dto/set-permission-override.dto';
import { SetMembershipShopsDto } from './dto/set-membership-shops.dto';

const MEMBER_SELECT = {
  id: true,
  roleId: true,
  allShops: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { id: true, name: true } },
  user: { select: { id: true, email: true, name: true } },
} as const;

@Injectable()
export class MembershipsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(companyId: string, query: ListMembershipsQueryDto) {
    const where = { companyId, ...(query.isActive !== undefined ? { isActive: query.isActive } : {}) };

    const [data, total] = await Promise.all([
      this.prisma.membership.findMany({ where, select: MEMBER_SELECT, orderBy: { createdAt: 'asc' }, skip: query.skip, take: query.take }),
      this.prisma.membership.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, id: string) {
    const membership = await this.prisma.membership.findFirst({
      where: { id, companyId },
      select: { ...MEMBER_SELECT, permissionOverrides: { select: { permissionKey: true, allow: true, createdAt: true } } },
    });
    if (!membership) throw new NotFoundException('Member not found');
    return membership;
  }

  /**
   * Reassigns a member's role and/or flips isActive - the same PATCH-does-
   * both-status-and-fields shape as company/shop. No separate deactivate
   * endpoint.
   */
  async update(companyId: string, id: string, dto: UpdateMembershipDto, caller: AuthClaims, ip?: string) {
    if (caller.membershipId === id) {
      throw new ForbiddenException('Cannot change your own role or active status through this endpoint');
    }

    const before = await this.prisma.membership.findFirst({
      where: { id, companyId },
      include: { role: { include: { permissions: true } } },
    });
    if (!before) throw new NotFoundException('Member not found');

    if (dto.roleId) {
      await assertCanGrantRole(this.prisma, companyId, dto.roleId, caller.permissions);
    }

    const holdsCompanyManage = before.role.permissions.some((p) => p.permissionKey === 'company.manage');
    const losingCompanyManage = holdsCompanyManage && (dto.isActive === false || (dto.roleId !== undefined && dto.roleId !== before.roleId));
    if (losingCompanyManage) {
      const otherManagers = await this.prisma.membership.count({
        where: { companyId, isActive: true, id: { not: id }, role: { permissions: { some: { permissionKey: 'company.manage' } } } },
      });
      if (otherManagers === 0) {
        throw new ConflictException({
          code: 'LAST_COMPANY_MANAGER',
          message: 'This would leave the company with no one who can manage it - assign company.manage elsewhere first',
        });
      }
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.membership.update({
        where: { id },
        data: {
          ...(dto.roleId !== undefined ? { roleId: dto.roleId } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.allShops !== undefined ? { allShops: dto.allShops } : {}),
        },
        select: MEMBER_SELECT,
      });
      await recordAudit(tx, {
        companyId,
        userId: caller.sub,
        action: 'membership.update',
        entityType: 'Membership',
        entityId: id,
        before: { roleId: before.roleId, isActive: before.isActive, allShops: before.allShops },
        after: { roleId: updated.roleId, isActive: updated.isActive, allShops: updated.allShops },
        ipAddress: ip,
      });
      return updated;
    });

    // Refers to the *affected member's* next token, not the caller's own -
    // their current one keeps the old role/permissions until it's re-minted
    // or expires (same bounded-staleness contract as every other claims change).
    return { membership, tokenRefreshRequired: true };
  }

  async listOverrides(companyId: string, membershipId: string) {
    const membership = await this.prisma.membership.findFirst({ where: { id: membershipId, companyId } });
    if (!membership) throw new NotFoundException('Member not found');

    return this.prisma.permissionOverride.findMany({
      where: { membershipId },
      select: { permissionKey: true, allow: true, createdAt: true, grantedBy: { select: { user: { select: { email: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Per-person allow/deny on top of the role - an explicit allow:false beats the role's own grant. */
  async setOverride(companyId: string, membershipId: string, dto: SetPermissionOverrideDto, caller: AuthClaims, ip?: string) {
    const membership = await this.prisma.membership.findFirst({ where: { id: membershipId, companyId } });
    if (!membership) throw new NotFoundException('Member not found');

    const permission = await this.prisma.permission.findUnique({ where: { key: dto.permissionKey } });
    if (!permission) throw new BadRequestException('Unknown permission key');

    // Same escalation guard as granting a role that carries company.manage -
    // handing it out one permission at a time is the same risk.
    if (dto.permissionKey === 'company.manage' && dto.allow && !caller.permissions.includes('company.manage')) {
      throw new ForbiddenException('Only an existing company.manage holder can grant that permission');
    }

    const override = await this.prisma.$transaction(async (tx) => {
      const upserted = await tx.permissionOverride.upsert({
        where: { membershipId_permissionKey: { membershipId, permissionKey: dto.permissionKey } },
        create: { membershipId, permissionKey: dto.permissionKey, allow: dto.allow, grantedById: caller.membershipId },
        update: { allow: dto.allow, grantedById: caller.membershipId },
      });
      await recordAudit(tx, {
        companyId,
        userId: caller.sub,
        action: 'membership.override.set',
        entityType: 'PermissionOverride',
        entityId: upserted.id,
        after: { permissionKey: dto.permissionKey, allow: dto.allow },
        ipAddress: ip,
      });
      return upserted;
    });

    return { override, tokenRefreshRequired: true };
  }

  async removeOverride(companyId: string, membershipId: string, permissionKey: string, caller: AuthClaims, ip?: string) {
    const membership = await this.prisma.membership.findFirst({ where: { id: membershipId, companyId } });
    if (!membership) throw new NotFoundException('Member not found');

    const existing = await this.prisma.permissionOverride.findUnique({
      where: { membershipId_permissionKey: { membershipId, permissionKey } },
    });
    if (!existing) throw new NotFoundException('No override set for that permission');

    await this.prisma.$transaction(async (tx) => {
      await tx.permissionOverride.delete({ where: { id: existing.id } });
      await recordAudit(tx, {
        companyId,
        userId: caller.sub,
        action: 'membership.override.remove',
        entityType: 'PermissionOverride',
        entityId: existing.id,
        before: { permissionKey, allow: existing.allow },
        ipAddress: ip,
      });
    });
  }

  async listShops(companyId: string, membershipId: string) {
    const membership = await this.prisma.membership.findFirst({ where: { id: membershipId, companyId } });
    if (!membership) throw new NotFoundException('Member not found');

    const shops = await this.prisma.membershipShop.findMany({
      where: { membershipId },
      select: { shop: { select: { id: true, name: true, code: true } } },
      orderBy: { shop: { name: 'asc' } },
    });

    return { allShops: membership.allShops, shops: shops.map((s) => s.shop) };
  }

  /**
   * Replaces the whole set, not add/remove - a replace is idempotent and
   * matches how a UI multi-select actually submits. Doesn't touch allShops
   * (set separately via update()) - a true allShops member keeps whatever
   * rows exist here, they just become irrelevant rather than wrong.
   */
  async setShops(companyId: string, membershipId: string, dto: SetMembershipShopsDto, caller: AuthClaims, ip?: string) {
    const membership = await this.prisma.membership.findFirst({ where: { id: membershipId, companyId } });
    if (!membership) throw new NotFoundException('Member not found');

    if (dto.shopIds.length > 0) {
      const count = await this.prisma.shop.count({ where: { id: { in: dto.shopIds }, companyId } });
      if (count !== dto.shopIds.length) {
        throw new BadRequestException('One or more shopIds do not belong to this company');
      }
    }

    const before = await this.prisma.membershipShop.findMany({ where: { membershipId }, select: { shopId: true } });

    const shops = await this.prisma.$transaction(async (tx) => {
      await tx.membershipShop.deleteMany({ where: { membershipId } });
      if (dto.shopIds.length > 0) {
        await tx.membershipShop.createMany({ data: dto.shopIds.map((shopId) => ({ membershipId, shopId })) });
      }

      await recordAudit(tx, {
        companyId,
        userId: caller.sub,
        action: 'membership.shops.set',
        entityType: 'Membership',
        entityId: membershipId,
        before: { shopIds: before.map((b) => b.shopId) },
        after: { shopIds: dto.shopIds },
        ipAddress: ip,
      });

      return tx.membershipShop.findMany({
        where: { membershipId },
        select: { shop: { select: { id: true, name: true, code: true } } },
        orderBy: { shop: { name: 'asc' } },
      });
    });

    return { allShops: membership.allShops, shops: shops.map((s) => s.shop), tokenRefreshRequired: true };
  }
}
