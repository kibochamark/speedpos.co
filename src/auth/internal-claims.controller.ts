import { Body, Controller, HttpCode, Post, UseGuards, VERSION_NEUTRAL } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from './decorators/public.decorator';
import { InternalSecretGuard } from './internal-secret.guard';
import { resolveClaims, ResolvedClaims } from './resolve-claims';

class ResolveClaimsDto {
  @IsString()
  userId!: string;

  @IsOptional()
  @IsString()
  activeCompanyId?: string;
}

/**
 * Called by customerfacing's `definePayload`, once per sign-in / token
 * mint, to resolve a user onto a company's permissions. Membership/Role/
 * Permission logic stays here, next to the tables it reads - customerfacing
 * never touches these tables directly.
 *
 * `VERSION_NEUTRAL`: this is not part of the public /v1 API surface: no
 * version prefix, and it should not be reachable from outside the
 * deployment's internal network in production.
 */
@Controller({ path: 'internal', version: VERSION_NEUTRAL })
export class InternalClaimsController {
  constructor(private readonly prisma: PrismaService) {}

  // @Public() bypasses PermissionsGuard (there's no Better Auth JWT yet at
  // this point - this call happens WHILE one is being minted).
  // InternalSecretGuard is this route's real, and only, gate.
  @Public()
  @UseGuards(InternalSecretGuard)
  @HttpCode(200)
  @Post('resolve-claims')
  async resolveClaims(@Body() dto: ResolveClaimsDto): Promise<ResolvedClaims> {
    return resolveClaims(this.prisma, dto.userId, dto.activeCompanyId ?? null);
  }
}
