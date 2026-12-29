import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ShopsService } from './shops.service';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { ListShopsQueryDto } from './dto/list-shops.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('shops')
export class ShopsController {
  constructor(private readonly shops: ShopsService) {}

  @Post()
  @RequirePermissions('shop.manage')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateShopDto) {
    return this.shops.create(companyId, dto, user.sub, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListShopsQueryDto) {
    return this.shops.list(companyId, user, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.shops.findOne(companyId, user, id);
  }

  @Patch(':id')
  @RequirePermissions('shop.manage')
  update(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: UpdateShopDto,
  ) {
    return this.shops.update(companyId, id, dto, user.sub, ip);
  }
}
