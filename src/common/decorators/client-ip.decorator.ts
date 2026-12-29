import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** The caller's IP address, for audit entries. */
export const ClientIp = createParamDecorator((_data: unknown, ctx: ExecutionContext): string | undefined => {
  const request = ctx.switchToHttp().getRequest();
  return request.ip;
});
