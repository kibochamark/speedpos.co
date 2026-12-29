import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route (or an entire controller) as exempt from PermissionsGuard.
 * Use sparingly - health checks, and nothing else that touches tenant data.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
