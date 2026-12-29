import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface ResolveLineDiscountInput {
  companyId: string;
  discountRateId?: string;
  discountAmount?: number;
  lineSubtotal: Prisma.Decimal;
  callerPermissions: string[];
  callerMembershipId: string;
  discountOverrideEnabled: boolean;
}

export interface ResolvedDiscount {
  discountAmount: Prisma.Decimal;
  discountRateId?: string;
  discountApprovedById?: string;
}

/**
 * discount.apply is the gate for touching a discount at all. Within a named
 * policy's standard `value`, that's all that's needed. Going further (up to
 * the policy's `maxValue`), or any ad-hoc amount with no named policy at
 * all, needs discount.override - AND the company-wide
 * discountOverrideEnabled switch, which sits above the permission, not
 * beside it (off collapses the value..maxValue window to nothing for
 * everyone, including an OWNER). Beyond maxValue entirely is a flat 400 -
 * no one can sell below the floor without changing the policy itself first.
 */
export async function resolveLineDiscount(prisma: PrismaService, input: ResolveLineDiscountInput): Promise<ResolvedDiscount> {
  const wantsDiscount = Boolean(input.discountRateId) || Boolean(input.discountAmount);
  if (!wantsDiscount) return { discountAmount: new Prisma.Decimal(0) };

  if (!input.callerPermissions.includes('discount.apply')) {
    throw new ForbiddenException('Missing permission(s): discount.apply');
  }

  if (!input.discountRateId) {
    assertOverrideAllowed(input);
    return { discountAmount: new Prisma.Decimal(input.discountAmount!), discountApprovedById: input.callerMembershipId };
  }

  const rate = await prisma.discountRate.findFirst({ where: { id: input.discountRateId, companyId: input.companyId, isActive: true } });
  if (!rate) throw new BadRequestException('Discount rate not found');

  const standardAmount = computeAmount(rate.type, rate.value, input.lineSubtotal);
  if (input.discountAmount === undefined) {
    return { discountAmount: standardAmount, discountRateId: rate.id };
  }

  const requested = new Prisma.Decimal(input.discountAmount);
  if (requested.lte(standardAmount)) {
    return { discountAmount: requested, discountRateId: rate.id };
  }

  const ceiling = rate.maxValue ? computeAmount(rate.type, rate.maxValue, input.lineSubtotal) : standardAmount;
  if (requested.gt(ceiling)) {
    throw new BadRequestException(`Requested discount exceeds this policy's maximum (${ceiling})`);
  }

  assertOverrideAllowed(input);
  return { discountAmount: requested, discountRateId: rate.id, discountApprovedById: input.callerMembershipId };
}

function computeAmount(type: string, value: Prisma.Decimal, lineSubtotal: Prisma.Decimal): Prisma.Decimal {
  return type === 'PERCENT' ? lineSubtotal.mul(value).div(100) : value;
}

function assertOverrideAllowed(input: ResolveLineDiscountInput) {
  if (!input.callerPermissions.includes('discount.override')) {
    throw new ForbiddenException('Missing permission(s): discount.override');
  }
  if (!input.discountOverrideEnabled) {
    throw new ForbiddenException({ code: 'DISCOUNT_OVERRIDE_DISABLED', message: 'This company has disabled discount overrides' });
  }
}
