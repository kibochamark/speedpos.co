import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { ListCustomersQueryDto } from './dto/list-customers.query.dto';
import { ListLedgerQueryDto } from './dto/list-ledger.query.dto';
import { OpeningBalanceDto } from './dto/opening-balance.dto';
import { WriteOffDebtDto } from './dto/write-off-debt.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('customers')
@RequirePermissions('customer.manage')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Post()
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateCustomerDto) {
    return this.customers.create(companyId, dto, user.sub, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @Query() query: ListCustomersQueryDto) {
    return this.customers.list(companyId, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.customers.findOne(companyId, id);
  }

  @Patch(':id')
  update(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customers.update(companyId, id, dto, user.sub, ip);
  }

  @Get(':id/statement')
  statement(@CompanyId() companyId: string, @Param('id') id: string, @Query() query: ListLedgerQueryDto) {
    return this.customers.statement(companyId, id, query);
  }

  @Get(':id/outstanding')
  outstanding(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.customers.outstanding(companyId, id);
  }

  @Post(':id/opening-balance')
  @RequirePermissions('credit.manage')
  openingBalance(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: OpeningBalanceDto,
  ) {
    return this.customers.openingBalance(companyId, id, dto, user, ip);
  }

  @Post(':id/write-off')
  @RequirePermissions('credit.manage')
  writeOff(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: WriteOffDebtDto,
  ) {
    return this.customers.writeOff(companyId, id, dto, user, ip);
  }
}
