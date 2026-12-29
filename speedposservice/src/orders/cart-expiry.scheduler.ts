import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { PrismaService } from '../prisma/prisma.service';
import { expireOrder, findStaleOrders, SYSTEM_USER_ID } from './order-expiry';

/**
 * The lazy flip in OrdersService only fires when a request happens to touch
 * a specific stale order - a cart nobody ever comes back to would otherwise
 * sit OPEN forever, its reservation permanently locked against real stock.
 * This is the backstop: every minute, find every order whose idle timer has
 * already lapsed, across every company, and expire it for real.
 */
@Injectable()
export class CartExpiryScheduler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CartExpiryScheduler.name);
  }

  // A cron run has no HTTP request to carry context for it the way
  // req.log.assign() does for a normal call - runInContext is pino's
  // equivalent for exactly that: every log line from one sweep, including
  // a per-order failure below, shares the same sweepId.
  @Cron(CronExpression.EVERY_MINUTE)
  sweep() {
    return this.logger.runInContext(() => this.doSweep(), { bindings: { sweepId: randomUUID() } });
  }

  private async doSweep() {
    const stale = await findStaleOrders(this.prisma);
    if (stale.length === 0) return;

    let expired = 0;
    for (const order of stale) {
      try {
        await expireOrder(this.prisma, order, SYSTEM_USER_ID);
        expired++;
      } catch (err) {
        this.logger.error({ err, orderId: order.id }, 'Failed to expire a stale cart');
      }
    }

    this.logger.info({ found: stale.length, expired }, `Expired ${expired}/${stale.length} stale cart(s)`);
  }
}
