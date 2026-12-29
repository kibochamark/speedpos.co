import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { postCustomerLedgerEntry } from '../common/customer-ledger';
import type { AuthClaims } from '../auth/claims.types';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { ListCustomersQueryDto } from './dto/list-customers.query.dto';
import { ListLedgerQueryDto } from './dto/list-ledger.query.dto';
import { OpeningBalanceDto } from './dto/opening-balance.dto';
import { WriteOffDebtDto } from './dto/write-off-debt.dto';

const CUSTOMER_SELECT = {
  id: true,
  type: true,
  name: true,
  businessName: true,
  phone: true,
  email: true,
  taxPin: true,
  isCreditCustomer: true,
  creditLimit: true,
  creditTermsDays: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  account: { select: { balance: true, currency: true } },
} as const;

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateCustomerDto, userId: string, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({ data: { companyId, ...dto }, select: CUSTOMER_SELECT });
      await tx.customerAccount.create({ data: { customerId: customer.id } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'customer.create',
        entityType: 'Customer',
        entityId: customer.id,
        after: { name: dto.name, phone: dto.phone, isCreditCustomer: dto.isCreditCustomer ?? false },
        ipAddress: ip,
      });
      return tx.customer.findUniqueOrThrow({ where: { id: customer.id }, select: CUSTOMER_SELECT });
    });
  }

  async list(companyId: string, query: ListCustomersQueryDto) {
    const where: Prisma.CustomerWhereInput = {
      companyId,
      isActive: query.isActive ?? true,
      ...(query.isCreditCustomer !== undefined ? { isCreditCustomer: query.isCreditCustomer } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' as const } },
              { phone: { contains: query.search } },
              { businessName: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.customer.findMany({ where, select: CUSTOMER_SELECT, orderBy: { name: 'asc' }, skip: query.skip, take: query.take }),
      this.prisma.customer.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id, companyId }, select: CUSTOMER_SELECT });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  async update(companyId: string, id: string, dto: UpdateCustomerDto, userId: string, ip?: string) {
    const before = await this.prisma.customer.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException('Customer not found');

    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.update({ where: { id }, data: dto, select: CUSTOMER_SELECT });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'customer.update',
        entityType: 'Customer',
        entityId: id,
        before: { isCreditCustomer: before.isCreditCustomer, creditLimit: before.creditLimit, isActive: before.isActive },
        after: { isCreditCustomer: customer.isCreditCustomer, creditLimit: customer.creditLimit, isActive: customer.isActive },
        ipAddress: ip,
      });
      return customer;
    });
  }

  private async getCustomerOrThrow(companyId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id, companyId } });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  /** One-time correction for a shop migrating off a paper ledger - rejected once the account has any history of its own, so it can never silently overwrite real activity. */
  async openingBalance(companyId: string, id: string, dto: OpeningBalanceDto, caller: AuthClaims, ip?: string) {
    await this.getCustomerOrThrow(companyId, id);

    const account = await this.prisma.customerAccount.findUniqueOrThrow({ where: { customerId: id } });
    const existingEntries = await this.prisma.customerLedgerEntry.count({ where: { accountId: account.id } });
    if (existingEntries > 0) {
      throw new ConflictException({ code: 'ACCOUNT_NOT_EMPTY', message: 'This account already has ledger history - an opening balance can only be set once, before any other entry' });
    }

    return this.prisma.$transaction(async (tx) => {
      const entry = await postCustomerLedgerEntry(tx, {
        customerId: id,
        entryType: 'OPENING_BALANCE',
        debit: new Prisma.Decimal(dto.amount),
        note: dto.note,
        recordedById: caller.membershipId!,
        businessDate: new Date(),
      });
      await recordAudit(tx, {
        companyId,
        userId: caller.sub,
        action: 'customer.openingBalance',
        entityType: 'Customer',
        entityId: id,
        after: { amount: dto.amount },
        ipAddress: ip,
      });
      return entry;
    });
  }

  /** Debt forgiven, never deleted - a BAD_DEBT_WRITE_OFF credit entry, same append-only principle as the rest of the ledger. */
  async writeOff(companyId: string, id: string, dto: WriteOffDebtDto, caller: AuthClaims, ip?: string) {
    await this.getCustomerOrThrow(companyId, id);

    return this.prisma.$transaction(async (tx) => {
      const entry = await postCustomerLedgerEntry(tx, {
        customerId: id,
        entryType: 'BAD_DEBT_WRITE_OFF',
        credit: new Prisma.Decimal(dto.amount),
        note: dto.reason,
        recordedById: caller.membershipId!,
        businessDate: new Date(),
      });
      await recordAudit(tx, {
        companyId,
        userId: caller.sub,
        action: 'customer.writeOff',
        entityType: 'Customer',
        entityId: id,
        after: { amount: dto.amount, reason: dto.reason },
        ipAddress: ip,
      });
      return entry;
    });
  }

  async statement(companyId: string, id: string, query: ListLedgerQueryDto) {
    const customer = await this.getCustomerOrThrow(companyId, id);
    const account = await this.prisma.customerAccount.findUniqueOrThrow({ where: { customerId: id } });

    const [entries, total] = await Promise.all([
      this.prisma.customerLedgerEntry.findMany({
        where: { accountId: account.id },
        select: { id: true, entryType: true, debit: true, credit: true, balanceAfter: true, saleId: true, repaymentId: true, note: true, businessDate: true, occurredAt: true },
        orderBy: { occurredAt: 'desc' },
        skip: query.skip,
        take: query.take,
      }),
      this.prisma.customerLedgerEntry.count({ where: { accountId: account.id } }),
    ]);

    return {
      balance: account.balance,
      creditLimit: customer.creditLimit,
      creditTermsDays: customer.creditTermsDays,
      entries: { data: entries, total, skip: query.skip, take: query.take },
    };
  }

  /** Unpaid credit sales with a computed due date - Customer.creditTermsDays, not a stored field on Sale. */
  async outstanding(companyId: string, id: string) {
    const customer = await this.getCustomerOrThrow(companyId, id);

    const sales = await this.prisma.sale.findMany({
      where: { customerId: id, companyId, type: 'CREDIT', balanceDue: { gt: 0 } },
      select: { id: true, saleNumber: true, shopId: true, total: true, amountPaid: true, balanceDue: true, businessDate: true },
      orderBy: { businessDate: 'asc' },
    });

    const now = new Date();
    const data = sales.map((sale) => {
      const dueDate = new Date(sale.businessDate);
      dueDate.setDate(dueDate.getDate() + customer.creditTermsDays);
      return { ...sale, dueDate, isOverdue: dueDate < now };
    });

    return { data, totalOutstanding: data.reduce((sum, s) => sum.add(s.balanceDue), new Prisma.Decimal(0)) };
  }
}
