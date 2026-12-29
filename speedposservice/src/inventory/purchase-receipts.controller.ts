import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { PurchaseReceiptsService } from './purchase-receipts.service';
import { CreatePurchaseReceiptDto } from './dto/create-purchase-receipt.dto';
import { ListPurchaseReceiptsQueryDto } from './dto/list-purchase-receipts.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('purchase-receipts')
export class PurchaseReceiptsController {
  constructor(private readonly purchaseReceipts: PurchaseReceiptsService) {}

  @Post()
  @RequirePermissions('stock.receive')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreatePurchaseReceiptDto) {
    return this.purchaseReceipts.create(companyId, user, dto, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListPurchaseReceiptsQueryDto) {
    return this.purchaseReceipts.list(companyId, user, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.purchaseReceipts.findOne(companyId, user, id);
  }
}
