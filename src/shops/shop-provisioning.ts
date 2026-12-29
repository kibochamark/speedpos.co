import { Prisma } from 'generated/prisma/client';

export interface CreateShopInput {
  companyId: string;
  name: string;
  code: string;
  address?: string;
  phone?: string;
}

/**
 * Every shop needs its two money rails to exist before any sale can post a
 * payment (see docs/user-journeys.md §1 step 2) - this is the one place
 * that invariant lives. Used by both company bootstrap (first shop) and
 * POST /v1/shops (additional shops). A plain function, not a service, so
 * CompaniesModule doesn't need to import ShopsModule.
 */
export async function createShopWithAccounts(tx: Prisma.TransactionClient, input: CreateShopInput) {
  const shop = await tx.shop.create({ data: input });

  const accounts = await tx.shopAccount.createManyAndReturn({
    data: [
      { companyId: input.companyId, shopId: shop.id, rail: 'CASH', name: 'Till Cash' },
      { companyId: input.companyId, shopId: shop.id, rail: 'MPESA', name: 'M-Pesa Till' },
    ],
  });

  return { ...shop, accounts };
}
