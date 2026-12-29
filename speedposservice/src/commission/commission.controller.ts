import { Controller, Get, Query } from '@nestjs/common';
import { CommissionService } from './commission.service';
import { ListCommissionEntriesQueryDto } from './dto/list-commission-entries.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('commission-entries')
export class CommissionController {
  constructor(private readonly commission: CommissionService) {}

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListCommissionEntriesQueryDto) {
    return this.commission.list(companyId, user, query);
  }
}
