import { Controller, Get, Query } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { ListInventoryQueryDto } from './dto/list-inventory.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListInventoryQueryDto) {
    return this.inventory.list(companyId, user, query);
  }
}
