import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { StockTransfersService } from './stock-transfers.service';
import { CreateStockTransferDto } from './dto/create-stock-transfer.dto';
import { ListStockTransfersQueryDto } from './dto/list-stock-transfers.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('stock-transfers')
@RequirePermissions('stock.transfer')
export class StockTransfersController {
  constructor(private readonly stockTransfers: StockTransfersService) {}

  @Post()
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateStockTransferDto) {
    return this.stockTransfers.create(companyId, user, dto, ip);
  }

  @Post(':id/receive')
  receive(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Param('id') id: string) {
    return this.stockTransfers.receive(companyId, user, id, ip);
  }

  @Post(':id/cancel')
  cancel(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Param('id') id: string) {
    return this.stockTransfers.cancel(companyId, user, id, ip);
  }

  @Get()
  @RequirePermissions()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListStockTransfersQueryDto) {
    return this.stockTransfers.list(companyId, user, query);
  }

  @Get(':id')
  @RequirePermissions()
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.stockTransfers.findOne(companyId, user, id);
  }
}
