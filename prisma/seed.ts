/**
 * Seed data for local development:
 *  - the global permission catalog
 *  - the five seeded system roles (companyId = null) with their permissions
 *  - a demo company with two shops, cash + M-Pesa accounts per shop
 *  - a small catalog (goods, a serial-tracked good, a service)
 *  - opening stock via proper StockMovement rows (not a direct cache write)
 *  - a credit (business) customer with a zero-balance account
 *  - one real Better Auth user, signed up over HTTP through customerfacing's
 *    own sign-up endpoint (so password hashing goes through Better Auth, not
 *    a raw insert), given an OWNER Membership on the demo company
 *
 * Better Auth now runs in ../customerfacing, not here, so creating a real
 * user means customerfacing's dev server must be running
 * (FRONTEND_URL, default http://localhost:3001) when you seed.
 *
 * Run via `prisma db seed` (wired in prisma.config.ts) or `tsx prisma/seed.ts`.
 */
import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:3001';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

// ---------------------------------------------------------------------------
// Permission catalog - deliberately not exhaustive, covers one permission per
// meaningful action across the lifecycle described in the schema plan.
// ---------------------------------------------------------------------------
const PERMISSIONS: { key: string; group: string; description: string }[] = [
  { key: 'company.manage', group: 'company', description: 'Manage company profile and settings' },
  { key: 'shop.manage', group: 'company', description: 'Create and manage shops' },
  { key: 'user.invite', group: 'team', description: 'Invite new team members' },
  { key: 'user.manage', group: 'team', description: "Manage team members and their shop access" },
  { key: 'role.manage', group: 'team', description: 'Create and edit roles and permissions' },

  { key: 'catalog.manage', group: 'catalog', description: 'Manage products, categories and suppliers' },

  { key: 'stock.adjust', group: 'inventory', description: 'Record stock adjustments (stock-take corrections)' },
  { key: 'stock.adjust.approve', group: 'inventory', description: 'Approve stock adjustments' },
  { key: 'stock.transfer', group: 'inventory', description: 'Initiate stock transfers between shops' },
  { key: 'stock.receive', group: 'inventory', description: 'Receive purchase stock (restock)' },
  { key: 'stock.writeoff', group: 'inventory', description: 'Write off damaged, lost or internally used stock' },

  { key: 'order.create', group: 'sales', description: 'Build and manage carts/orders' },
  { key: 'order.cancel', group: 'sales', description: 'Cancel an order' },
  { key: 'discount.apply', group: 'sales', description: 'Apply a preset discount rate' },
  { key: 'discount.override', group: 'sales', description: 'Apply a discount beyond preset rates' },
  { key: 'sale.create', group: 'sales', description: 'Take payment / complete a sale' },
  { key: 'payment.record', group: 'sales', description: 'Record payments against a sale' },

  { key: 'refund.create', group: 'refunds', description: 'Process a point-in-time refund' },
  { key: 'refund.approve', group: 'refunds', description: 'Approve a refund' },

  { key: 'customer.manage', group: 'customers', description: 'Manage customer records' },
  { key: 'credit.manage', group: 'customers', description: 'Manage credit accounts and limits' },
  { key: 'credit.repayment', group: 'customers', description: 'Record credit repayments' },

  { key: 'treasury.expense', group: 'treasury', description: 'Record shop expenses' },
  { key: 'treasury.transfer', group: 'treasury', description: 'Transfer funds between shop accounts' },
  { key: 'day.close', group: 'treasury', description: 'Close the business day' },

  { key: 'commission.manage', group: 'commission', description: 'View and manage commission payouts' },

  { key: 'audit.view', group: 'reporting', description: 'View audit logs' },
  { key: 'report.view', group: 'reporting', description: 'View reports' },
];

const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

const CASHIER_PERMISSIONS = [
  'order.create',
  'order.cancel',
  'discount.apply',
  'sale.create',
  'payment.record',
  'refund.create',
  'customer.manage',
  'credit.repayment',
];

const STOCK_CONTROLLER_PERMISSIONS = [
  'catalog.manage',
  'stock.adjust',
  'stock.transfer',
  'stock.receive',
  'stock.writeoff',
  'report.view',
];

const MANAGER_PERMISSIONS = [
  'shop.manage',
  'user.invite',
  'catalog.manage',
  'stock.adjust',
  'stock.adjust.approve',
  'stock.transfer',
  'stock.receive',
  'stock.writeoff',
  'order.create',
  'order.cancel',
  'discount.apply',
  'discount.override',
  'sale.create',
  'payment.record',
  'refund.create',
  'refund.approve',
  'customer.manage',
  'credit.manage',
  'credit.repayment',
  'treasury.expense',
  'treasury.transfer',
  'day.close',
  'commission.manage',
  'audit.view',
  'report.view',
];

// ADMIN gets everything except owning the company record itself.
const ADMIN_PERMISSIONS = ALL_PERMISSION_KEYS.filter((k) => k !== 'company.manage');

const SYSTEM_ROLES: { name: string; permissions: string[] }[] = [
  { name: 'OWNER', permissions: ALL_PERMISSION_KEYS },
  { name: 'ADMIN', permissions: ADMIN_PERMISSIONS },
  { name: 'MANAGER', permissions: MANAGER_PERMISSIONS },
  { name: 'CASHIER', permissions: CASHIER_PERMISSIONS },
  { name: 'STOCK_CONTROLLER', permissions: STOCK_CONTROLLER_PERMISSIONS },
];

async function seedPermissionsAndRoles() {
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: { group: perm.group, description: perm.description },
      create: perm,
    });
  }

  const roleIds: Record<string, string> = {};

  for (const role of SYSTEM_ROLES) {
    const existing = await prisma.role.findFirst({
      where: { companyId: null, name: role.name },
    });

    const row = existing
      ? await prisma.role.update({
          where: { id: existing.id },
          data: { isSystem: true, description: `Seeded system role: ${role.name}` },
        })
      : await prisma.role.create({
          data: {
            companyId: null,
            name: role.name,
            isSystem: true,
            description: `Seeded system role: ${role.name}`,
          },
        });

    roleIds[role.name] = row.id;

    for (const key of role.permissions) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionKey: { roleId: row.id, permissionKey: key } },
        update: {},
        create: { roleId: row.id, permissionKey: key },
      });
    }
  }

  console.log(`Seeded ${PERMISSIONS.length} permissions and ${SYSTEM_ROLES.length} system roles.`);
  return roleIds;
}

async function seedDemoCompany() {
  const company = await prisma.company.upsert({
    where: { slug: 'demo-electronics' },
    update: {},
    create: {
      name: 'Demo Electronics & Accessories',
      slug: 'demo-electronics',
      currency: 'KES',
      timezone: 'Africa/Nairobi',
      settings: {
        create: {
          cartHoldMinutes: 5,
          pendingHoldMinutes: 30,
          defaultCommissionRate: 5,
        },
      },
    },
  });

  const [shopA, shopB] = await Promise.all([
    prisma.shop.upsert({
      where: { companyId_code: { companyId: company.id, code: 'CBD' } },
      update: {},
      create: { companyId: company.id, name: 'CBD Branch', code: 'CBD', address: 'Moi Avenue, Nairobi' },
    }),
    prisma.shop.upsert({
      where: { companyId_code: { companyId: company.id, code: 'WESTLANDS' } },
      update: {},
      create: { companyId: company.id, name: 'Westlands Branch', code: 'WESTLANDS', address: 'Westlands, Nairobi' },
    }),
  ]);

  for (const shop of [shopA, shopB]) {
    await prisma.shopAccount.upsert({
      where: { shopId_rail: { shopId: shop.id, rail: 'CASH' } },
      update: {},
      create: { companyId: company.id, shopId: shop.id, rail: 'CASH', name: 'Till Cash' },
    });
    await prisma.shopAccount.upsert({
      where: { shopId_rail: { shopId: shop.id, rail: 'MPESA' } },
      update: {},
      create: { companyId: company.id, shopId: shop.id, rail: 'MPESA', name: 'M-Pesa Till' },
    });
  }

  const category = await prisma.category.upsert({
    where: { id: '00000000-0000-7000-8000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-7000-8000-000000000001',
      companyId: company.id,
      name: 'Phone & Computer Accessories',
    },
  });

  const products = await Promise.all([
    prisma.product.upsert({
      where: { companyId_sku: { companyId: company.id, sku: 'USBC-CABLE-1M' } },
      update: {},
      create: {
        companyId: company.id,
        categoryId: category.id,
        sku: 'USBC-CABLE-1M',
        barcode: '6009123456781',
        name: 'USB-C Cable 1m',
        sellingPrice: 350,
        averageCost: 180,
        commissionRate: 5,
        commissionType: 'PERCENT',
      },
    }),
    prisma.product.upsert({
      where: { companyId_sku: { companyId: company.id, sku: 'PWR-BANK-10K' } },
      update: {},
      create: {
        companyId: company.id,
        categoryId: category.id,
        sku: 'PWR-BANK-10K',
        barcode: '6009123456798',
        name: '10,000mAh Power Bank',
        sellingPrice: 2500,
        averageCost: 1600,
        isSerialTracked: true,
        commissionRate: 8,
        commissionType: 'PERCENT',
      },
    }),
    prisma.product.upsert({
      where: { companyId_sku: { companyId: company.id, sku: 'SVC-SCREEN-FIT' } },
      update: {},
      create: {
        companyId: company.id,
        categoryId: category.id,
        sku: 'SVC-SCREEN-FIT',
        name: 'Screen Protector Fitting (Service)',
        type: 'SERVICE',
        trackStock: false,
        sellingPrice: 200,
      },
    }),
  ]);

  const customer = await prisma.customer.upsert({
    where: { id: '00000000-0000-7000-8000-000000000002' },
    update: {},
    create: {
      id: '00000000-0000-7000-8000-000000000002',
      companyId: company.id,
      type: 'BUSINESS',
      name: 'Jane Wanjiru',
      businessName: 'Wanjiru Cyber Cafe',
      phone: '+254700000000',
      isCreditCustomer: true,
      creditLimit: 50000,
      creditTermsDays: 30,
      account: { create: { balance: 0 } },
    },
  });

  console.log(`Seeded demo company "${company.name}" with 2 shops, ${products.length} products, 1 credit customer.`);
  return { company, shops: [shopA, shopB], products, customer };
}

// Idempotent: skips any shop/product pair that already has an
// OPENING_BALANCE movement, so reseeding a dev database doesn't keep
// stacking phantom stock on every run.
async function seedOpeningStock(
  company: { id: string },
  shops: { id: string }[],
  products: { id: string; sku: string; averageCost: unknown }[],
  performedById: string,
) {
  const businessDate = new Date();
  businessDate.setUTCHours(0, 0, 0, 0);
  const openingQty = 20;
  let created = 0;

  for (const shop of shops) {
    for (const product of products.filter((p) => p.sku !== 'SVC-SCREEN-FIT')) {
      const alreadySeeded = await prisma.stockMovement.findFirst({
        where: { shopId: shop.id, productId: product.id, reason: 'OPENING_BALANCE' },
      });
      if (alreadySeeded) continue;

      await prisma.$transaction([
        prisma.shopInventory.upsert({
          where: { shopId_productId: { shopId: shop.id, productId: product.id } },
          update: { quantityOnHand: { increment: openingQty } },
          create: { shopId: shop.id, productId: product.id, quantityOnHand: openingQty },
        }),
        prisma.stockMovement.create({
          data: {
            companyId: company.id,
            shopId: shop.id,
            productId: product.id,
            quantity: openingQty,
            reason: 'OPENING_BALANCE',
            unitCost: product.averageCost as never,
            balanceAfter: openingQty,
            performedById,
            businessDate,
          },
        }),
      ]);
      created++;
    }
  }

  console.log(`Seeded opening stock for ${created} shop/product pairs (skipped pairs already seeded).`);
}

async function seedOwnerUser(companyId: string, ownerRoleId: string) {
  const email = 'owner@demo-electronics.test';
  const password = 'DemoOwner!2345';
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    const res = await fetch(`${FRONTEND_URL}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: 'Demo Owner' }),
    });
    if (!res.ok) {
      throw new Error(
        `Could not sign up the seed owner via ${FRONTEND_URL} (${res.status}). ` +
          'Is customerfacing\'s dev server running (pnpm dev, port 3001)?',
      );
    }
    const body = (await res.json()) as { user: { id: string } };
    // Re-fetch rather than trust the response shape as-is - keeps this
    // script tied to our own Prisma types, not customerfacing's API shape.
    user = await prisma.user.findUniqueOrThrow({ where: { id: body.user.id } });
  }

  const membership = await prisma.membership.upsert({
    where: { userId_companyId: { userId: user.id, companyId } },
    update: {},
    create: { userId: user.id, companyId, roleId: ownerRoleId, allShops: true },
  });

  console.log(`Seeded owner user ${email} (password: DemoOwner!2345) with an OWNER membership.`);
  return membership;
}

async function main() {
  const roleIds = await seedPermissionsAndRoles();
  const { company, shops, products } = await seedDemoCompany();
  // Owner membership must exist before opening stock can be attributed to it.
  const ownerMembership = await seedOwnerUser(company.id, roleIds.OWNER);
  await seedOpeningStock(company, shops, products, ownerMembership.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
