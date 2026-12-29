import { Controller, Get, Param, Query } from '@nestjs/common';
import { SalesService } from './sales.service';
import { ListSalesQueryDto } from './dto/list-sales.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListSalesQueryDto) {
    return this.sales.list(companyId, user, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.sales.findOne(companyId, user, id);
  }

  @Get(':id/receipt')
  receipt(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.sales.receipt(companyId, user, id);
  }
}
