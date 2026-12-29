import 'server-only';

export interface ResolvedClaims {
  membershipId: string | null;
  companyId: string | null;
  allShops: boolean;
  shopIds: string[];
  permissions: string[];
  role: string | null;
  companySuspended: boolean;
}

// Fail-safe default on a network hiccup: zero permissions (can authenticate,
// can't do anything), but NOT flagged as suspended - a transient failure
// here must never be misread as "this company is suspended."
const EMPTY_CLAIMS: ResolvedClaims = {
  membershipId: null,
  companyId: null,
  allShops: false,
  shopIds: [],
  permissions: [],
  role: null,
  companySuspended: false,
};

/**
 * Calls speedposservice's internal /internal/resolve-claims endpoint.
 * Membership/Role/Permission logic stays in that repo, next to the tables
 * it reads (rbac.prisma) - this function is the one seam between "Better
 * Auth knows a user signed in" and "here's what they're allowed to do."
 *
 * Fails CLOSED: any error here returns zero permissions rather than
 * throwing and breaking sign-in entirely. A user who can authenticate but
 * do nothing is the safe failure mode; a user who can't sign in at all
 * because the internal network hiccuped is not.
 */
export async function resolveClaimsRemote(
  userId: string,
  activeCompanyId?: string | null,
): Promise<ResolvedClaims> {
  try {
    const res = await fetch(`${process.env.SPEEDPOS_INTERNAL_URL}/internal/resolve-claims`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': process.env.INTERNAL_API_SECRET!,
      },
      body: JSON.stringify({ userId, activeCompanyId: activeCompanyId ?? undefined }),
    });

    if (!res.ok) {
      console.error(`resolve-claims failed: ${res.status} ${res.statusText}`);
      return EMPTY_CLAIMS;
    }
    // speedposservice wraps every response as { data }, including this one.
    const body = (await res.json()) as { data: ResolvedClaims };
    return body.data;
  } catch (err) {
    console.error('resolve-claims request failed', err);
    return EMPTY_CLAIMS;
  }
}
