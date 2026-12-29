import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaModule } from '../src/prisma/prisma.module';
import { CommonModule } from '../src/common/common.module';
import { AuthModule } from '../src/auth/auth.module';
import { OrdersModule } from '../src/orders/orders.module';
import { SalesModule } from '../src/sales/sales.module';
import { PaymentsModule } from '../src/payments/payments.module';
import { CommissionModule } from '../src/commission/commission.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { PermissionsGuard } from '../src/auth/permissions.guard';
import { createShopWithAccounts } from '../src/shops/shop-provisioning';
import type { AuthClaims } from '../src/auth/claims.types';

/**
 * User story: "As a cashier, I open a cart for a walk-in customer, add two
 * widgets, and ring it up for cash - the sale should be recorded correctly
 * and the till should actually hold the money afterward."
 *
 * This is a real end-to-end test: real HTTP routing, real controllers and
 * services, real Postgres (the same one speedposservice already runs
 * against) - nothing about Orders/Sales/Inventory is mocked. The only
 * thing stubbed is PermissionsGuard, so the test never has to run
 * customerfacing or mint a real JWT just to prove "who's calling" - it
 * hands the guard a fixed, fully-permissioned AuthClaims object instead.
 *
 * Imports a scoped slice of the app (Orders/Sales/Payments/Commission +
 * their shared plumbing), not the whole AppModule - several unrelated
 * modules (catalog, customers, shops' own controller, ...) pull in
 * @nestjs/mapped-types, which - like @nestjs/config, @nestjs/schedule and
 * jose, see test/mocks/ - ships ESM-only and can't be require()'d under
 * Jest's default CommonJS runtime. This story doesn't touch any of them,
 * so there's nothing lost by leaving them out.
 */
describe('Completing a cash sale (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let shopId: string;
  let productId: string;
  let testClaims: AuthClaims;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        LoggerModule.forRoot({ pinoHttp: { level: 'silent' } }),
        PrismaModule,
        CommonModule,
        AuthModule,
        OrdersModule,
        SalesModule,
        PaymentsModule,
        CommissionModule,
      ],
    })
      .overrideGuard(PermissionsGuard)
      .useValue({
        canActivate: (context: import('@nestjs/common').ExecutionContext) => {
          context.switchToHttp().getRequest().auth = testClaims;
          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();

    prisma = app.get(PrismaService);

    // Fixtures - a fresh company so this test never collides with another
    // run's data, built from the exact same helpers production code uses
    // (createShopWithAccounts), not hand-rolled SQL.
    const suffix = Date.now();
    const company = await prisma.company.create({ data: { name: 'E2E Test Co', slug: `e2e-test-co-${suffix}` } });
    await prisma.companySettings.create({ data: { companyId: company.id } });

    const shop = await createShopWithAccounts(prisma, { companyId: company.id, name: 'E2E Test Shop', code: `E2E${suffix}` });
    shopId = shop.id;

    const role = await prisma.role.findFirstOrThrow({ where: { name: 'OWNER', companyId: null } });
    const user = await prisma.user.create({ data: { id: `e2e-user-${suffix}`, name: 'Amina', email: `amina-${suffix}@example.com` } });
    const membership = await prisma.membership.create({
      data: { userId: user.id, companyId: company.id, roleId: role.id, allShops: true },
    });

    const product = await prisma.product.create({
      data: { companyId: company.id, sku: `WIDGET-${suffix}`, name: 'Test Widget', type: 'GOOD', sellingPrice: 1000, trackStock: false },
    });
    productId = product.id;

    testClaims = {
      v: 1,
      sub: user.id,
      email: user.email,
      membershipId: membership.id,
      companyId: company.id,
      allShops: true,
      shopIds: [],
      role: 'OWNER',
      permissions: ['order.create', 'order.cancel', 'sale.create', 'payment.record'],
      companySuspended: false,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 900,
      iss: 'test',
      aud: 'test',
    };
  });

  afterAll(async () => {
    await app.close();
  });

  it('completes a cash sale and credits the till for exactly what was paid', async () => {
    const http = app.getHttpServer();

    // 1. Open the cart.
    const orderRes = await request(http).post('/v1/orders').send({ shopId }).expect(201);
    expect(orderRes.body.data.status).toBe('OPEN');
    const orderId = orderRes.body.data.id;

    // 2. Add two widgets at 1000 each.
    const lineRes = await request(http)
      .post(`/v1/orders/${orderId}/lines`)
      .send({ productId, quantity: 2 })
      .expect(201);
    expect(lineRes.body.data.total).toBe('2000');

    // 3. Pay cash, exactly the order total.
    const saleRes = await request(http)
      .post(`/v1/orders/${orderId}/complete`)
      .send({ payments: [{ method: 'CASH', amount: 2000 }] })
      .expect(201);

    expect(saleRes.body.data.status).toBe('COMPLETED');
    expect(saleRes.body.data.total).toBe('2000');
    expect(saleRes.body.data.saleNumber).toMatch(/^SALE-\d{6}$/);

    // 4. The till actually holds the money now - not just the API's say-so.
    const cashAccount = await prisma.shopAccount.findUniqueOrThrow({
      where: { shopId_rail: { shopId, rail: 'CASH' } },
    });
    expect(cashAccount.currentBalance.toString()).toBe('2000');
  });

  it('rejects completing with the wrong payment total, and leaves the order OPEN', async () => {
    const http = app.getHttpServer();

    const orderRes = await request(http).post('/v1/orders').send({ shopId }).expect(201);
    const orderId = orderRes.body.data.id;
    await request(http).post(`/v1/orders/${orderId}/lines`).send({ productId, quantity: 1 }).expect(201);

    await request(http)
      .post(`/v1/orders/${orderId}/complete`)
      .send({ payments: [{ method: 'CASH', amount: 1 }] })
      .expect(400);

    const stillOpen = await request(http).get(`/v1/orders/${orderId}`).expect(200);
    expect(stillOpen.body.data.status).toBe('OPEN');
  });
});
