import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { StockMovementsService } from './stock-movements.service';
import { CreateStockMovementDto } from './dto/create-stock-movement.dto';
import { ListStockMovementsQueryDto } from './dto/list-stock-movements.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('stock-movements')
export class StockMovementsController {
  constructor(private readonly stockMovements: StockMovementsService) {}

  @Post()
  @RequirePermissions('stock.writeoff')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateStockMovementDto) {
    return this.stockMovements.create(companyId, user, dto, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListStockMovementsQueryDto) {
    return this.stockMovements.list(companyId, user, query);
  }
}
