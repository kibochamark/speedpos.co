import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Put, Query } from '@nestjs/common';
import { MembershipsService } from './memberships.service';
import { ListMembershipsQueryDto } from './dto/list-memberships.query.dto';
import { UpdateMembershipDto } from './dto/update-membership.dto';
import { SetPermissionOverrideDto } from './dto/set-permission-override.dto';
import { SetMembershipShopsDto } from './dto/set-membership-shops.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('memberships')
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get()
  @RequirePermissions('user.manage')
  list(@CompanyId() companyId: string, @Query() query: ListMembershipsQueryDto) {
    return this.memberships.list(companyId, query);
  }

  @Get(':id')
  @RequirePermissions('user.manage')
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.memberships.findOne(companyId, id);
  }

  @Patch(':id')
  @RequirePermissions('user.manage')
  update(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: UpdateMembershipDto,
  ) {
    return this.memberships.update(companyId, id, dto, user, ip);
  }

  @Get(':id/overrides')
  @RequirePermissions('role.manage')
  listOverrides(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.memberships.listOverrides(companyId, id);
  }

  @Put(':id/overrides')
  @RequirePermissions('role.manage')
  setOverride(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: SetPermissionOverrideDto,
  ) {
    return this.memberships.setOverride(companyId, id, dto, user, ip);
  }

  @Delete(':id/overrides/:permissionKey')
  @RequirePermissions('role.manage')
  @HttpCode(204)
  removeOverride(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Param('permissionKey') permissionKey: string,
  ) {
    return this.memberships.removeOverride(companyId, id, permissionKey, user, ip);
  }

  @Get(':id/shops')
  @RequirePermissions('user.manage')
  listShops(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.memberships.listShops(companyId, id);
  }

  @Put(':id/shops')
  @RequirePermissions('user.manage')
  setShops(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: SetMembershipShopsDto,
  ) {
    return this.memberships.setShops(companyId, id, dto, user, ip);
  }
}
