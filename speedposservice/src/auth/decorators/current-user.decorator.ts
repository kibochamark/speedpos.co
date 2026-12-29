import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthClaims } from '../claims.types';

/**
 * Pulls the verified claims PermissionsGuard attached to the request.
 * Only valid on a route the guard actually ran against (i.e. not @Public()).
 *
 * Usage: `me(@CurrentUser() user: AuthClaims) { ... }`
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthClaims => {
    const request = ctx.switchToHttp().getRequest();
    return request.auth;
  },
);
