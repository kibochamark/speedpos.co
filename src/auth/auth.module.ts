import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TokenVerifierService } from './token-verifier.service';
import { PermissionsGuard } from './permissions.guard';
import { InternalSecretGuard } from './internal-secret.guard';
import { MeController } from './me.controller';
import { InternalClaimsController } from './internal-claims.controller';

/**
 * Registers PermissionsGuard as APP_GUARD, which makes it run for every
 * route in the application, in every version, with no per-controller
 * `@UseGuards()` needed. A route opts OUT with @Public(), not the other
 * way round - the safe default is "locked", not "open".
 *
 * This module no longer mounts a Better Auth server instance - that now
 * lives in customerfacing. This service verifies tokens (TokenVerifierService)
 * and resolves permissions on request (InternalClaimsController); it never
 * signs anything.
 */
@Module({
  controllers: [MeController, InternalClaimsController],
  providers: [
    TokenVerifierService,
    InternalSecretGuard,
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  exports: [TokenVerifierService],
})
export class AuthModule {}
