import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { postShopAccountEntry } from '../common/account-ledger';
import { postCustomerLedgerEntry } from '../common/customer-ledger';
import { assertNoOlderOpenDay } from '../common/day-close';
import type { AuthClaims } from '../auth/claims.types';
import { assertShopAccess } from '../shops/shop-access';
import { shopScopeWhere } from '../shops/shop-scope';
import { CreateCreditRepaymentDto } from './dto/create-credit-repayment.dto';
import { ListCreditRepaymentsQueryDto } from './dto/list-credit-repayments.query.dto';

const REPAYMENT_SELECT = {
  id: true,
  customerId: true,
  shopId: true,
  totalAmount: true,
  note: true,
  businessDate: true,
  createdAt: true,
  recordedById: true,
  recordedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
  allocations: { select: { id: true, saleId: true, amount: true } },
  payments: { select: { id: true, method: true, amount: true, reference: true } },
} as const;

@Injectable()
export class CreditRepaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * One transaction: pays down the customer's debt AND lands the money in
   * the shop's till - these are two sides of the same event, never split
   * across two calls. Default allocation is oldest-unpaid-credit-sale-first;
   * passing `allocations` overrides it (e.g. the customer insists on
   * settling a specific invoice first).
   */
  async create(companyId: string, claims: AuthClaims, dto: CreateCreditRepaymentDto, ip?: string) {
    await assertShopAccess(this.prisma, claims, companyId, dto.shopId);

    const customer = await this.prisma.customer.findFirst({ where: { id: dto.customerId, companyId } });
    if (!customer) throw new BadRequestException('Customer not found');

    for (const payment of dto.payments) {
      if (payment.method === 'MPESA' && !payment.reference) {
        throw new BadRequestException('reference is required for MPESA payments');
      }
    }

    const totalAmount = dto.payments.reduce((sum, p) => sum.add(new Prisma.Decimal(p.amount)), new Prisma.Decimal(0));

    const outstandingSales = await this.prisma.sale.findMany({
      where: { customerId: dto.customerId, companyId, type: 'CREDIT', balanceDue: { gt: 0 } },
      select: { id: true, balanceDue: true },
      orderBy: { businessDate: 'asc' },
    });
    const balanceBySale = new Map(outstandingSales.map((s) => [s.id, s.balanceDue]));

    let allocations: { saleId: string; amount: Prisma.Decimal }[];
    if (dto.allocations && dto.allocations.length > 0) {
      const allocationTotal = dto.allocations.reduce((sum, a) => sum.add(new Prisma.Decimal(a.amount)), new Prisma.Decimal(0));
      if (!allocationTotal.equals(totalAmount)) {
        throw new BadRequestException(`Allocation total (${allocationTotal}) does not match payment total (${totalAmount})`);
      }
      allocations = dto.allocations.map((a) => {
        const remaining = balanceBySale.get(a.saleId);
        if (!remaining) throw new BadRequestException(`Sale ${a.saleId} is not an outstanding credit sale for this customer`);
        const amount = new Prisma.Decimal(a.amount);
        if (amount.gt(remaining)) {
          throw new BadRequestException(`Allocation of ${amount} to sale ${a.saleId} exceeds its remaining balance of ${remaining}`);
        }
        return { saleId: a.saleId, amount };
      });
    } else {
      allocations = [];
      let remainingToAllocate = totalAmount;
      for (const sale of outstandingSales) {
        if (remainingToAllocate.lte(0)) break;
        const amount = Prisma.Decimal.min(sale.balanceDue, remainingToAllocate);
        allocations.push({ saleId: sale.id, amount });
        remainingToAllocate = remainingToAllocate.sub(amount);
      }
      if (remainingToAllocate.gt(0)) {
        throw new BadRequestException(`Payment total (${totalAmount}) exceeds this customer's total outstanding credit (${totalAmount.sub(remainingToAllocate)})`);
      }
    }

    const businessDate = new Date();
    const recordedById = claims.membershipId!;

    const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
    await assertNoOlderOpenDay(this.prisma, dto.shopId, businessDate, settings?.requireDayCloseBeforeSales ?? false);

    const repayment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.creditRepayment.create({
        data: { companyId, customerId: dto.customerId, shopId: dto.shopId, totalAmount, recordedById, note: dto.note, businessDate },
      });

      for (const allocation of allocations) {
        await tx.repaymentAllocation.create({ data: { repaymentId: created.id, saleId: allocation.saleId, amount: allocation.amount } });
        await tx.sale.update({
          where: { id: allocation.saleId },
          data: { balanceDue: { decrement: allocation.amount }, amountPaid: { increment: allocation.amount } },
        });
      }

      for (const payment of dto.payments) {
        const amount = new Prisma.Decimal(payment.amount);
        const isMpesa = payment.method === 'MPESA';

        const createdPayment = await tx.payment.create({
          data: {
            companyId,
            shopId: dto.shopId,
            direction: 'IN',
            method: payment.method,
            amount,
            reference: payment.reference,
            confirmedById: isMpesa ? recordedById : undefined,
            confirmedAt: isMpesa ? new Date() : undefined,
            repaymentId: created.id,
            businessDate,
            recordedById,
          },
        });

        await postShopAccountEntry(tx, {
          companyId,
          shopId: dto.shopId,
          rail: payment.method,
          direction: 'IN',
          amount,
          source: 'CREDIT_REPAYMENT',
          paymentId: createdPayment.id,
          businessDate,
          recordedById,
        });
      }

      await postCustomerLedgerEntry(tx, {
        customerId: dto.customerId,
        entryType: 'REPAYMENT',
        credit: totalAmount,
        repaymentId: created.id,
        note: dto.note,
        recordedById,
        businessDate,
      });

      await recordAudit(tx, {
        companyId,
        shopId: dto.shopId,
        userId: claims.sub,
        action: 'creditRepayment.create',
        entityType: 'CreditRepayment',
        entityId: created.id,
        after: { customerId: dto.customerId, totalAmount: totalAmount.toString(), allocations },
        ipAddress: ip,
      });

      return tx.creditRepayment.findUniqueOrThrow({ where: { id: created.id }, select: REPAYMENT_SELECT });
    });

    return repayment;
  }

  async list(companyId: string, claims: AuthClaims, query: ListCreditRepaymentsQueryDto) {
    const where: Prisma.CreditRepaymentWhereInput = {
      companyId,
      shop: shopScopeWhere(claims, companyId),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.shopId ? { shopId: query.shopId } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.creditRepayment.findMany({ where, select: REPAYMENT_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.creditRepayment.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, claims: AuthClaims, id: string) {
    const repayment = await this.prisma.creditRepayment.findFirst({
      where: { id, companyId, shop: shopScopeWhere(claims, companyId) },
      select: REPAYMENT_SELECT,
    });
    if (!repayment) throw new NotFoundException('Credit repayment not found');
    return repayment;
  }
}
