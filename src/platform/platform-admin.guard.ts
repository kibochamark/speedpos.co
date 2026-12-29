import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';

/**
 * Gates /platform/* routes with a shared secret you hold - not a Membership,
 * not a Better Auth JWT at all. Mirrors InternalSecretGuard exactly. "For
 * now" per the schema plan: a real multi-person platform-admin role can
 * replace just this one guard later without touching anything it gates.
 *
 * In production this should also sit behind network-level restriction, same
 * caveat as InternalSecretGuard.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const provided = request.headers['x-platform-admin-secret'];
    const expected = process.env.PLATFORM_ADMIN_SECRET!;

    if (!expected || typeof provided !== 'string' || !this.isEqual(provided, expected)) {
      throw new UnauthorizedException('Invalid platform admin secret');
    }
    return true;
  }

  private isEqual(provided: string, expected: string): boolean {
    const a = createHash('sha256').update(provided).digest();
    const b = createHash('sha256').update(expected).digest();
    return timingSafeEqual(a, b);
  }
}
