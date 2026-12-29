import { Module } from '@nestjs/common';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { CreditRepaymentsController } from './credit-repayments.controller';
import { CreditRepaymentsService } from './credit-repayments.service';

@Module({
  controllers: [CustomersController, CreditRepaymentsController],
  providers: [CustomersService, CreditRepaymentsService],
})
export class CustomersModule {}
