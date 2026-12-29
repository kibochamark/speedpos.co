import type { PrismaClient } from '../../generated/prisma/client';

export interface ResolvedClaims {
  membershipId: string | null;
  companyId: string | null;
  allShops: boolean;
  shopIds: string[];
  permissions: string[];
  role: string | null;
  companySuspended: boolean;
}

/**
 * Resolves a Better Auth user onto exactly one company's permissions, for
 * stamping into the JWT at sign-in. This is the one piece of authorization
 * Better Auth itself knows nothing about - it only ever knows `user.id`.
 *
 * Picks the Membership whose companyId matches `activeCompanyId` (the
 * session's pinned company) if given and active; otherwise the user's
 * oldest active Membership. A user with zero memberships (mid-invite, not
 * yet onboarded) gets an empty-permission result rather than a failed
 * sign-in - every permission-gated route then correctly rejects them via
 * the guard, which is the right failure mode (they can still sign in and
 * see "no company yet" rather than being locked out entirely).
 */
export async function resolveClaims(
  db: PrismaClient,
  userId: string,
  activeCompanyId?: string | null,
): Promise<ResolvedClaims> {
  const membership = await db.membership.findFirst({
    where: {
      userId,
      isActive: true,
      ...(activeCompanyId ? { companyId: activeCompanyId } : {}),
    },
    orderBy: { createdAt: 'asc' },
    include: {
      role: { include: { permissions: true } },
      membershipShops: { select: { shopId: true } },
      company: { select: { status: true } },
    },
  });

  if (!membership) {
    return {
      membershipId: null,
      companyId: null,
      allShops: false,
      shopIds: [],
      permissions: [],
      role: null,
      companySuspended: false,
    };
  }

  // Soft delete: a SUSPENDED company locks out every member entirely -
  // PermissionsGuard rejects every non-public request for this claim, not
  // just permission-gated ones (unlike an empty `permissions` array alone).
  // membershipId/companyId/role stay populated for audit/debugging, but no
  // endpoint - including GET /v1/companies/me - is reachable while this is
  // true; the frontend distinguishes this from other errors via the
  // COMPANY_SUSPENDED code PermissionsGuard throws.
  if (membership.company.status === 'SUSPENDED') {
    return {
      membershipId: membership.id,
      companyId: membership.companyId,
      role: membership.role.name,
      allShops: membership.allShops,
      shopIds: membership.membershipShops.map((ms) => ms.shopId),
      permissions: [],
      companySuspended: true,
    };
  }

  const granted = new Set(membership.role.permissions.map((p) => p.permissionKey));

  const overrides = await db.permissionOverride.findMany({
    where: { membershipId: membership.id },
  });
  for (const override of overrides) {
    if (override.allow) granted.add(override.permissionKey);
    else granted.delete(override.permissionKey);
  }

  return {
    membershipId: membership.id,
    companyId: membership.companyId,
    role: membership.role.name,
    allShops: membership.allShops,
    shopIds: membership.membershipShops.map((ms) => ms.shopId),
    permissions: Array.from(granted),
    companySuspended: false,
  };
}
