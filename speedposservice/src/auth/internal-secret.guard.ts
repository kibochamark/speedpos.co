import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';

/**
 * Gates service-to-service calls (currently just /internal/resolve-claims)
 * with a shared secret, not a Better Auth JWT - there IS no JWT yet at the
 * point this gets called; customerfacing's definePayload calls this WHILE
 * minting one.
 *
 * Deliberately not PermissionsGuard/JWT-based. In production this should
 * also sit behind network-level restriction (not reachable from the public
 * internet) - this guard is a second layer, not the only one.
 */
@Injectable()
export class InternalSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const provided = request.headers['x-internal-secret'];
    const expected = process.env.INTERNAL_API_SECRET;

    if (!expected || typeof provided !== 'string' || !this.isEqual(provided, expected)) {
      throw new UnauthorizedException('Invalid internal secret');
    }
    return true;
  }

  // Hash both sides to fixed-length buffers first so timingSafeEqual (which
  // requires equal-length input) can't throw on a length mismatch, and so
  // comparing an attacker-supplied string doesn't leak timing information
  // about the real secret's length or contents.
  private isEqual(provided: string, expected: string): boolean {
    const a = createHash('sha256').update(provided).digest();
    const b = createHash('sha256').update(expected).digest();
    return timingSafeEqual(a, b);
  }
}
