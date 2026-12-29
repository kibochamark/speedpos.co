import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { RefundsService } from './refunds.service';
import { CreateRefundDto } from './dto/create-refund.dto';
import { ListRefundsQueryDto } from './dto/list-refunds.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('refunds')
export class RefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Post()
  @RequirePermissions('refund.create')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateRefundDto) {
    return this.refunds.create(companyId, user, dto, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListRefundsQueryDto) {
    return this.refunds.list(companyId, user, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.refunds.findOne(companyId, user, id);
  }
}
