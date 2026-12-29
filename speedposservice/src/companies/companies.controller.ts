import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('companies')
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  // No @RequirePermissions: a brand-new user's token has zero permissions
  // because no Membership exists yet - a valid token is the only
  // requirement. See the schema plan's "Entry point A".
  @Post()
  async create(@CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateCompanyDto) {
    const result = await this.companies.provisionCompany({ userId: user.sub, ...dto, ip });
    // The caller's current token still has zero permissions - it was minted
    // before this Membership existed. They must re-mint it.
    return { ...result, tokenRefreshRequired: true };
  }

  @Get('me')
  getMe(@CompanyId() companyId: string) {
    return this.companies.getMe(companyId);
  }

  @Patch('me')
  @RequirePermissions('company.manage')
  update(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: UpdateCompanyDto) {
    return this.companies.updateCompany(companyId, dto, user.sub, ip);
  }

  @Patch('me/settings')
  @RequirePermissions('company.manage')
  updateSettings(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Body() dto: UpdateCompanySettingsDto,
  ) {
    return this.companies.updateSettings(companyId, dto, user.sub, ip);
  }
}
