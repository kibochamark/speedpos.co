import { BadRequestException, Body, Controller, Post, UseGuards, VERSION_NEUTRAL } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { CompaniesService } from './companies.service';
import { CreatePlatformCompanyDto } from './dto/create-platform-company.dto';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from '../auth/decorators/public.decorator';
import { PlatformAdminGuard } from '../platform/platform-admin.guard';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import { CommonService } from 'src/common/common.service';
/**
 * Platform-admin-provisioned company creation - the "rent / managed
 * onboarding" path (see the schema plan). Gated by a shared secret, not a
 * Membership - there is no caller token at all here.
 */
// VERSION_NEUTRAL: this isn't part of the public /v1 API surface - no
// version prefix, same as InternalClaimsController. It's a platform-level
// operation, not a versioned business endpoint.
@Controller({ path: 'platform/companies', version: VERSION_NEUTRAL })
@Public()
@UseGuards(PlatformAdminGuard)
export class PlatformCompaniesController {
  constructor(
    private readonly companies: CompaniesService,
    private readonly prisma: PrismaService,
    private readonly commonService: CommonService,
  ) {}

  @Post()
  async create(@ClientIp() ip: string, @Body() dto: CreatePlatformCompanyDto) {
    const { userId, isNewUser } = await this.resolveAdminUser(dto.adminEmail, dto.adminName);

    const { company, shop, membership } = await this.companies.provisionCompany({
      userId,
      ...dto,
      ip,
    });

    let passwordResetSent = false;
    if (isNewUser) {
      await this.commonService.requestPasswordReset(dto.adminEmail, `${process.env.FRONTEND_URL}/reset-password`);
      passwordResetSent = true;
    }

    return {
      company,
      shop,
      membership,
      adminUser: { id: userId, email: dto.adminEmail },
      passwordResetSent,
    };
  }

  // A random, never-logged password - we never see or choose the admin's
  // real credential, they always set it themselves via the reset-password
  // email below. If the email is already taken, reuse that account instead
  // of erroring - they just gain a second Membership in this new company.
  private async resolveAdminUser(email: string, name: string) {
    const signUp = await this.commonService.signUpUser(email, randomBytes(32).toString('base64'), name);
    if (signUp.ok && signUp.userId) {
      return { userId: signUp.userId, isNewUser: true };
    }

    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!existing) {
      throw new BadRequestException('Could not create or find the admin user');
    }
    return { userId: existing.id, isNewUser: false };
  }
}
