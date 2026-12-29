import { Module } from '@nestjs/common';
import { PurchaseReceiptsController } from './purchase-receipts.controller';
import { PurchaseReceiptsService } from './purchase-receipts.service';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { StockMovementsController } from './stock-movements.controller';
import { StockMovementsService } from './stock-movements.service';
import { StockAdjustmentsController } from './stock-adjustments.controller';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { StockTransfersController } from './stock-transfers.controller';
import { StockTransfersService } from './stock-transfers.service';

@Module({
  controllers: [
    PurchaseReceiptsController,
    InventoryController,
    StockMovementsController,
    StockAdjustmentsController,
    StockTransfersController,
  ],
  providers: [PurchaseReceiptsService, InventoryService, StockMovementsService, StockAdjustmentsService, StockTransfersService],
})
export class InventoryModule {}
