import { Module } from '@nestjs/common';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';
import { TransfersController } from './transfers.controller';
import { TransfersService } from './transfers.service';
import { DayCloseController } from './day-close.controller';
import { DayCloseService } from './day-close.service';

@Module({
  controllers: [ExpensesController, TransfersController, DayCloseController],
  providers: [ExpensesService, TransfersService, DayCloseService],
})
export class TreasuryModule {}
