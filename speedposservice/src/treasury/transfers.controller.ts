import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { TransfersService } from './transfers.service';
import { CreateAccountTransferDto } from './dto/create-account-transfer.dto';
import { ListAccountTransfersQueryDto } from './dto/list-account-transfers.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('account-transfers')
@RequirePermissions('treasury.transfer')
export class TransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @Post()
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateAccountTransferDto) {
    return this.transfers.create(companyId, user, dto, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListAccountTransfersQueryDto) {
    return this.transfers.list(companyId, user, query);
  }
}
