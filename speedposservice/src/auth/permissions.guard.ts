import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PinoLogger } from 'nestjs-pino';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';
import { PERMISSIONS_KEY } from './decorators/require-permissions.decorator';
import { TokenVerifierService } from './token-verifier.service';

/**
 * Runs before every controller handler in the app (registered as APP_GUARD
 * - see AuthModule). Nest's versioning (URI/header/whatever) only decides
 * which controller a request reaches; it has no bearing on this guard,
 * which runs identically for every version once routing has matched.
 *
 * Per request:
 *   1. @Public() route?            -> allow, skip everything else.
 *   2. No/garbled Bearer token?    -> 401.
 *   3. Token fails JWKS/exp check? -> 401.
 *   4. Attach claims to request.auth (so @CurrentUser() and services can
 *      read who's calling).
 *   5. Company suspended?          -> 403 COMPANY_SUSPENDED, full lockout -
 *      unlike an empty `permissions` array, this blocks *every* route,
 *      including ones with no @RequirePermissions at all.
 *   6. @RequirePermissions(...) on this route, any missing from the
 *      token's permissions? -> 403.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenVerifier: TokenVerifierService,
    private readonly logger: PinoLogger,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const token = this.extractBearerToken(request);
    console.log('Extracted token:', token); // Debugging line to check the extracted token
    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    try {
      request.auth = await this.tokenVerifier.verify(token);
    } catch {
      // jose throws for a bad signature, wrong issuer/audience, or an
      // expired token - callers don't get to distinguish those, which is
      // the point (don't leak why a token is invalid). Never log the raw
      // token either way - it's a live credential, not debug data.
      throw new UnauthorizedException('Invalid or expired token');
    }

    // Merges into this request's AsyncLocalStorage-backed logging context
    // (set up per-request by pino-http before any guard runs) - every log
    // line for the rest of this request, including the one pino-http
    // itself writes on completion, now carries who made it, with no
    // service having to pass it in by hand.
    this.logger.assign({
      companyId: request.auth.companyId,
      membershipId: request.auth.membershipId,
      role: request.auth.role,
    });

    if (request.auth.companySuspended) {
      throw new ForbiddenException({ code: 'COMPANY_SUSPENDED', message: 'This company is suspended' });
    }

    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) ?? [];

    if (required.length > 0) {
      const granted: string[] = request.auth.permissions ?? [];
      const missing = required.filter((p) => !granted.includes(p));
      if (missing.length > 0) {
        throw new ForbiddenException(`Missing permission(s): ${missing.join(', ')}`);
      }
    }

    return true;
  }

  private extractBearerToken(request: { headers: Record<string, unknown> }): string | null {
    const header = request.headers['authorization'];
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
    return header.slice('Bearer '.length).trim() || null;
  }
}
