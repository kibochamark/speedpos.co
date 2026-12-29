import { Controller, Get, Query } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { ListPaymentsQueryDto } from './dto/list-payments.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListPaymentsQueryDto) {
    return this.payments.list(companyId, user, query);
  }
}
