import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { CartExpiryScheduler } from './cart-expiry.scheduler';

@Module({
  controllers: [OrdersController],
  providers: [OrdersService, CartExpiryScheduler],
})
export class OrdersModule {}
