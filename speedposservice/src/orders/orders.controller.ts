import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { AddOrderLineDto } from './dto/add-order-line.dto';
import { ListOrdersQueryDto } from './dto/list-orders.query.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CompleteOrderDto } from './dto/complete-order.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @RequirePermissions('order.create')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateOrderDto) {
    return this.orders.create(companyId, user, dto, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListOrdersQueryDto) {
    return this.orders.list(companyId, user, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Param('id') id: string) {
    return this.orders.findOne(companyId, user, id, ip);
  }

  @Post(':id/lines')
  @RequirePermissions('order.create')
  addLine(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: AddOrderLineDto,
  ) {
    return this.orders.addLine(companyId, user, id, dto, ip);
  }

  @Delete(':id/lines/:lineId')
  @RequirePermissions('order.create')
  removeLine(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Param('lineId') lineId: string,
  ) {
    return this.orders.removeLine(companyId, user, id, lineId, ip);
  }

  @Post(':id/park')
  @RequirePermissions('order.create')
  park(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Param('id') id: string) {
    return this.orders.park(companyId, user, id, ip);
  }

  @Post(':id/reopen')
  @RequirePermissions('order.create')
  reopen(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Param('id') id: string) {
    return this.orders.reopen(companyId, user, id, ip);
  }

  @Post(':id/cancel')
  @RequirePermissions('order.cancel')
  cancel(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.orders.cancel(companyId, user, id, dto, ip);
  }

  @Post(':id/complete')
  @RequirePermissions('sale.create', 'payment.record')
  complete(
    @CompanyId() companyId: string,
    @CurrentUser() user: AuthClaims,
    @ClientIp() ip: string,
    @Param('id') id: string,
    @Body() dto: CompleteOrderDto,
  ) {
    return this.orders.complete(companyId, user, id, dto, ip);
  }
}
