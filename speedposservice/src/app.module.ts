import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { pinoHttpOptions } from './common/logger.config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { CompaniesModule } from './companies/companies.module';
import { ShopsModule } from './shops/shops.module';
import { CatalogModule } from './catalog/catalog.module';
import { InvitationsModule } from './invitations/invitations.module';
import { MembershipsModule } from './memberships/memberships.module';
import { InventoryModule } from './inventory/inventory.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { PermissionsModule } from './permissions/permissions.module';
import { RolesModule } from './roles/roles.module';
import { DiscountsModule } from './discounts/discounts.module';
import { OrdersModule } from './orders/orders.module';
import { SalesModule } from './sales/sales.module';
import { PaymentsModule } from './payments/payments.module';
import { CommissionModule } from './commission/commission.module';
import { CustomersModule } from './customers/customers.module';
import { RefundsModule } from './refunds/refunds.module';
import { TreasuryModule } from './treasury/treasury.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    LoggerModule.forRoot({ pinoHttp: pinoHttpOptions }),
    ScheduleModule.forRoot(),
    PrismaModule,
    CommonModule,
    AuthModule,
    CompaniesModule,
    ShopsModule,
    CatalogModule,
    InvitationsModule,
    MembershipsModule,
    InventoryModule,
    AuditLogsModule,
    PermissionsModule,
    RolesModule,
    DiscountsModule,
    OrdersModule,
    SalesModule,
    PaymentsModule,
    CommissionModule,
    CustomersModule,
    RefundsModule,
    TreasuryModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
