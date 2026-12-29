import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { isUniqueViolation } from '../common/prisma-errors';
import { slugify } from '../common/slug';
import { createShopWithAccounts } from '../shops/shop-provisioning';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto';

export interface ProvisionCompanyInput {
  userId: string;
  name: string;
  currency?: string;
  timezone?: string;
  shopName?: string;
  shopCode?: string;
  shopAddress?: string;
  shopPhone?: string;
  ip?: string;
}

const MAX_SLUG_ATTEMPTS = 5;

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The shared core behind both POST /v1/companies (self-serve) and
   * POST /platform/companies (platform-admin-provisioned) - see the schema
   * plan's "Company provisioning" section. Creates Company + Settings +
   * first Shop + its 2 money rails + an OWNER Membership, in one
   * transaction, for the given userId.
   */
  async provisionCompany(input: ProvisionCompanyInput) {
    const existing = await this.prisma.membership.findFirst({
      where: { userId: input.userId, isActive: true },
      select: { companyId: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ALREADY_HAS_COMPANY',
        message: 'This user already belongs to a company',
        companyId: existing.companyId,
      });
    }

    // companyId is nullable on Role, and Postgres doesn't dedupe NULLs in a
    // unique index - findFirst, not findUnique on the compound key.
    const ownerRole = await this.prisma.role.findFirst({
      where: { companyId: null, name: 'OWNER', isSystem: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!ownerRole) throw new Error('System roles are not seeded');

    const base = slugify(input.name);

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
      const slug = await this.nextSlugCandidate(base, attempt);

      try {
        return await this.prisma.$transaction(async (tx) => {
          const company = await tx.company.create({
            data: {
              name: input.name,
              slug,
              currency: input.currency ?? 'KES',
              timezone: input.timezone ?? 'Africa/Nairobi',
              settings: { create: {} },
            },
            include: { settings: true },
          });

          const shop = await createShopWithAccounts(tx, {
            companyId: company.id,
            name: input.shopName ?? 'Main Branch',
            code: input.shopCode ?? 'MAIN',
            address: input.shopAddress,
            phone: input.shopPhone,
          });

          const membership = await tx.membership.create({
            data: { userId: input.userId, companyId: company.id, roleId: ownerRole.id, allShops: true },
          });

          await recordAudit(tx, {
            companyId: company.id,
            userId: input.userId,
            action: 'company.create',
            entityType: 'Company',
            entityId: company.id,
            after: company,
            ipAddress: input.ip,
          });

          return { company, shop, membership };
        });
      } catch (e) {
        if (isUniqueViolation(e, 'companies_slug_key') && attempt < MAX_SLUG_ATTEMPTS - 1) {
          continue; // try the next slug candidate
        }
        throw e;
      }
    }

    throw new Error('Could not generate a unique company slug');
  }

  private async nextSlugCandidate(base: string, attempt: number): Promise<string> {
    if (attempt === 0) return base;
    if (attempt < MAX_SLUG_ATTEMPTS - 1) return `${base}-${attempt + 1}`;
    // Final attempt: a random suffix guarantees termination under concurrent
    // signups with the same company name.
    return `${base}-${randomUUID().slice(0, 6)}`;
  }

  async getMe(companyId: string) {
    return this.prisma.company.findUniqueOrThrow({
      where: { id: companyId },
      include: { settings: true },
    });
  }

  async updateCompany(companyId: string, dto: UpdateCompanyDto, userId: string, ip?: string) {
    const before = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!before) throw new NotFoundException('Company not found');

    return this.prisma.$transaction(async (tx) => {
      const company = await tx.company.update({ where: { id: companyId }, data: dto });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'company.update',
        entityType: 'Company',
        entityId: companyId,
        before,
        after: company,
        ipAddress: ip,
      });
      return company;
    });
  }

  async updateSettings(companyId: string, dto: UpdateCompanySettingsDto, userId: string, ip?: string) {
    const before = await this.prisma.companySettings.findUnique({ where: { companyId } });
    if (!before) throw new NotFoundException('Company settings not found');

    return this.prisma.$transaction(async (tx) => {
      const settings = await tx.companySettings.update({ where: { companyId }, data: dto });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'company.settings.update',
        entityType: 'CompanySettings',
        entityId: settings.id,
        before,
        after: settings,
        ipAddress: ip,
      });
      return settings;
    });
  }
}
