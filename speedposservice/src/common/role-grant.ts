import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * The actual privilege-escalation rule, on a raw permission-key list: a set
 * that carries `company.manage` requires the caller to already hold it -
 * otherwise any `user.invite`/`user.manage`/`role.manage` holder (e.g. a
 * MANAGER) could hand out the maximal permission, either by granting an
 * existing role that carries it (assertCanGrantRole) or by building a new
 * custom role that carries it (role creation/permission assignment). One
 * rule, every caller of either goes through this.
 */
export function assertCanAssignPermissions(permissionKeys: string[], callerPermissions: string[], message: string) {
  if (permissionKeys.includes('company.manage') && !callerPermissions.includes('company.manage')) {
    throw new ForbiddenException(message);
  }
}

/**
 * Privilege-escalation guard shared by every place an *existing* role gets
 * handed to someone (invitations, direct member creation, role reassignment).
 * Checked by the role's actual resolved permissions, not its name, so it
 * still holds if a company clones/renames OWNER.
 */
export async function assertCanGrantRole(prisma: PrismaService, companyId: string, roleId: string, callerPermissions: string[]) {
  // A role may be a seeded system role (companyId null) or this company's
  // own custom one - never another company's.
  const role = await prisma.role.findFirst({
    where: { id: roleId, OR: [{ companyId: null }, { companyId }] },
    include: { permissions: true },
  });
  if (!role) throw new BadRequestException('Role not found');

  assertCanAssignPermissions(
    role.permissions.map((p) => p.permissionKey),
    callerPermissions,
    'Only an existing company.manage holder can grant that role',
  );
  return role;
}
