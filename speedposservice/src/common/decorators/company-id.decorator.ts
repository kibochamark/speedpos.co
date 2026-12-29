import { createParamDecorator, ExecutionContext, ForbiddenException } from '@nestjs/common';

/**
 * Narrows @CurrentUser().companyId to a plain string, throwing if the
 * caller has no company yet. Removes the same null-check from every
 * handler that needs one; the value is still passed explicitly into
 * service methods, not injected invisibly.
 */
export const CompanyId = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest();
  const companyId = request.auth?.companyId;
  if (!companyId) {
    throw new ForbiddenException('No company context - create a company first.');
  }
  return companyId;
});
