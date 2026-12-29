import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CreditRepaymentsService } from './credit-repayments.service';
import { CreateCreditRepaymentDto } from './dto/create-credit-repayment.dto';
import { ListCreditRepaymentsQueryDto } from './dto/list-credit-repayments.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('credit-repayments')
export class CreditRepaymentsController {
  constructor(private readonly repayments: CreditRepaymentsService) {}

  @Post()
  @RequirePermissions('credit.repayment')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateCreditRepaymentDto) {
    return this.repayments.create(companyId, user, dto, ip);
  }

  @Get()
  @RequirePermissions('credit.manage')
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListCreditRepaymentsQueryDto) {
    return this.repayments.list(companyId, user, query);
  }

  @Get(':id')
  @RequirePermissions('credit.manage')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.repayments.findOne(companyId, user, id);
  }
}
