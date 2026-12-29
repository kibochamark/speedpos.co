import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthClaims } from './claims.types';

@Controller('auth')
export class MeController {
  // No @Version() needed: enableVersioning's defaultVersion covers this
  // route automatically. GET /v1/auth/me.
  @Get('me')
  me(@CurrentUser() user: AuthClaims) {
    return user;
  }
}
