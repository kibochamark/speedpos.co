import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { SetRolePermissionsDto } from './dto/set-role-permissions.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  list(@CompanyId() companyId: string) {
    return this.roles.list(companyId);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.roles.findOne(companyId, id);
  }

  @Post()
  @RequirePermissions('role.manage')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateRoleDto) {
    return this.roles.create(companyId, user, dto, ip);
  }

  @Patch(':id')
  @RequirePermissions('role.manage')
  updateMetadata(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.roles.updateMetadata(companyId, user, id, dto, ip);
  }

  @Put(':id/permissions')
  @RequirePermissions('role.manage')
  setPermissions(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: SetRolePermissionsDto,
  ) {
    return this.roles.setPermissions(companyId, user, id, dto, ip);
  }
}
