import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Declares the permission key(s) a route requires, e.g.
 * `@RequirePermissions('refund.approve')`. ALL listed permissions must be
 * present in the caller's resolved claims - there is no "any of" variant;
 * split the route if you need that.
 *
 * A route with no @RequirePermissions at all still requires a valid token
 * (PermissionsGuard denies by default) - it just doesn't check any specific
 * permission beyond that.
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
