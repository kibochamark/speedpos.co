import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { assertCanAssignPermissions } from '../common/role-grant';
import type { AuthClaims } from '../auth/claims.types';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { SetRolePermissionsDto } from './dto/set-role-permissions.dto';

const ROLE_SELECT = {
  id: true,
  companyId: true,
  name: true,
  isSystem: true,
  description: true,
  createdById: true,
  createdBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  createdAt: true,
  updatedAt: true,
  permissions: { select: { permissionKey: true } },
} as const;

type RawRole = { permissions: { permissionKey: string }[] } & Record<string, unknown>;

/** Flattens the RolePermission join rows into a plain permissionKeys array - matches how overrides/claims already expose permission keys elsewhere. */
function shapeRole({ permissions, ...role }: RawRole) {
  return { ...role, permissionKeys: permissions.map((p) => p.permissionKey) };
}

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  /** System roles (companyId null, shared by every tenant) plus this company's own - never another company's. */
  async list(companyId: string) {
    const roles = await this.prisma.role.findMany({
      where: { OR: [{ companyId: null }, { companyId }] },
      select: ROLE_SELECT,
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });
    return roles.map(shapeRole);
  }

  async findOne(companyId: string, id: string) {
    const role = await this.prisma.role.findFirst({
      where: { id, OR: [{ companyId: null }, { companyId }] },
      select: ROLE_SELECT,
    });
    if (!role) throw new NotFoundException('Role not found');
    return shapeRole(role);
  }

  async create(companyId: string, claims: AuthClaims, dto: CreateRoleDto, ip?: string) {
    await this.assertValidPermissionKeys(dto.permissionKeys);
    assertCanAssignPermissions(
      dto.permissionKeys,
      claims.permissions,
      'Only an existing company.manage holder can create a role with that permission',
    );

    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.role.create({
        data: {
          companyId,
          name: dto.name,
          description: dto.description,
          isSystem: false,
          createdById: claims.membershipId!,
          permissions: { create: dto.permissionKeys.map((key) => ({ permissionKey: key })) },
        },
        select: ROLE_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        userId: claims.sub,
        action: 'role.create',
        entityType: 'Role',
        entityId: created.id,
        after: { name: dto.name, description: dto.description, permissionKeys: dto.permissionKeys },
        ipAddress: ip,
      });

      return created;
    });

    return shapeRole(role);
  }

  async updateMetadata(companyId: string, claims: AuthClaims, id: string, dto: UpdateRoleDto, ip?: string) {
    const before = await this.findMutableRoleOrThrow(companyId, id);

    const role = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.role.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
        },
        select: ROLE_SELECT,
      });

      await recordAudit(tx, {
        companyId,
        userId: claims.sub,
        action: 'role.update',
        entityType: 'Role',
        entityId: id,
        before: { name: before.name, description: before.description },
        after: { name: updated.name, description: updated.description },
        ipAddress: ip,
      });

      return updated;
    });

    return shapeRole(role);
  }

  async setPermissions(companyId: string, claims: AuthClaims, id: string, dto: SetRolePermissionsDto, ip?: string) {
    await this.findMutableRoleOrThrow(companyId, id);

    await this.assertValidPermissionKeys(dto.permissionKeys);
    assertCanAssignPermissions(
      dto.permissionKeys,
      claims.permissions,
      'Only an existing company.manage holder can assign that permission',
    );

    const role = await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      if (dto.permissionKeys.length > 0) {
        await tx.rolePermission.createMany({ data: dto.permissionKeys.map((key) => ({ roleId: id, permissionKey: key })) });
      }
      const updated = await tx.role.findUniqueOrThrow({ where: { id }, select: ROLE_SELECT });

      await recordAudit(tx, {
        companyId,
        userId: claims.sub,
        action: 'role.permissions.set',
        entityType: 'Role',
        entityId: id,
        after: { permissionKeys: dto.permissionKeys },
        ipAddress: ip,
      });

      return updated;
    });

    return shapeRole(role);
  }

  /** Only this company's own roles are ever mutable - system roles (shared by every tenant) are rejected explicitly, not just left invisible, since "this exists but you can't touch it" is more useful here than a bare 404 (nothing about a seeded role's existence is a secret). */
  private async findMutableRoleOrThrow(companyId: string, id: string) {
    const role = await this.prisma.role.findFirst({ where: { id, OR: [{ companyId: null }, { companyId }] } });
    if (!role) throw new NotFoundException('Role not found');
    if (role.isSystem) throw new BadRequestException('System roles cannot be modified - create your own role instead');
    return role;
  }

  private async assertValidPermissionKeys(keys: string[]) {
    if (keys.length === 0) return;
    const unique = [...new Set(keys)];
    const found = await this.prisma.permission.findMany({ where: { key: { in: unique } }, select: { key: true } });
    const foundKeys = new Set(found.map((f) => f.key));
    const missing = unique.filter((k) => !foundKeys.has(k));
    if (missing.length > 0) throw new BadRequestException(`Unknown permission key(s): ${missing.join(', ')}`);
  }
}
