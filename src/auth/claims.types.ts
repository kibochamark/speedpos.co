/**
 * The shape of the JWT payload Better Auth's `jwt` plugin signs. Better Auth
 * itself now runs in `customerfacing` (see that repo's `src/lib/auth.ts`),
 * not here - this service is a pure resource server. This file is still the
 * contract every guard/service in *this* app relies on; keep it in sync by
 * hand with the frontend's `definePayload`, which is what actually produces
 * it (via resolveClaims() in this repo, called over HTTP - see
 * internal-claims.controller.ts).
 *
 * If this shape ever changes, bump CLAIMS_VERSION and branch on `v` wherever
 * a token is read. This matters because the token TTL is 15 minutes: a
 * deploy that changes the payload shape will still see old-shape tokens in
 * flight for up to 15 minutes afterwards, and code reading them must not
 * crash on a field that isn't there yet.
 */
export const CLAIMS_VERSION = 1;

export interface AuthClaims {
  /** Claims schema version - see CLAIMS_VERSION above. */
  v: number;
  /** Better Auth user id (`user.id`). */
  sub: string;
  email: string;
  /** Null when the user has no active Membership anywhere yet (mid-invite). */
  membershipId: string | null;
  companyId: string | null;
  /** true = every shop in the company; false = exactly `shopIds`. */
  allShops: boolean;
  shopIds: string[];
  /** The shop the UI was last pinned to (Session.activeShopId), if any. */
  activeShopId?: string;
  role: string | null;
  /**
   * Resolved once at sign-in: RolePermission for the member's role, then
   * PermissionOverride on top (an explicit allow=false revokes). See the
   * resolution order documented in rbac.prisma.
   */
  permissions: string[];
  /**
   * True when the company is SUSPENDED. Unlike an empty `permissions`
   * array (which only blocks permission-gated routes), this blocks
   * *everything* non-public in PermissionsGuard - a full lockout, not just
   * a mutation lockout. Accurate as of the last token mint, same staleness
   * window as `permissions`.
   */
  companySuspended: boolean;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}
