import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { DiscountsService } from './discounts.service';
import { CreateDiscountRateDto } from './dto/create-discount-rate.dto';
import { UpdateDiscountRateDto } from './dto/update-discount-rate.dto';
import { ListDiscountRatesQueryDto } from './dto/list-discount-rates.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('discount-rates')
export class DiscountsController {
  constructor(private readonly discounts: DiscountsService) {}

  @Post()
  @RequirePermissions('discount.override')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateDiscountRateDto) {
    return this.discounts.create(companyId, dto, user.sub, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @Query() query: ListDiscountRatesQueryDto) {
    return this.discounts.list(companyId, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.discounts.findOne(companyId, id);
  }

  @Patch(':id')
  @RequirePermissions('discount.override')
  update(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: UpdateDiscountRateDto,
  ) {
    return this.discounts.update(companyId, id, dto, user.sub, ip);
  }
}
