import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { ListStockAdjustmentsQueryDto } from './dto/list-stock-adjustments.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('stock-adjustments')
export class StockAdjustmentsController {
  constructor(private readonly stockAdjustments: StockAdjustmentsService) {}

  @Post()
  @RequirePermissions('stock.adjust')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateStockAdjustmentDto) {
    return this.stockAdjustments.create(companyId, user, dto, ip);
  }

  @Post(':id/approve')
  @RequirePermissions('stock.adjust.approve')
  approve(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Param('id') id: string) {
    return this.stockAdjustments.approve(companyId, user, id, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListStockAdjustmentsQueryDto) {
    return this.stockAdjustments.list(companyId, user, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.stockAdjustments.findOne(companyId, user, id);
  }
}
