import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { generateEan13 } from '../common/barcode';
import { isUniqueViolation } from '../common/prisma-errors';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ListProductsQueryDto } from './dto/list-products.query.dto';

const MAX_BARCODE_ATTEMPTS = 5;

// p.* plus the joined category columns and ranking columns the search query
// adds - stripped back out before the response is shaped (see searchByText).
interface ProductSearchRow {
  id: string;
  companyId: string;
  sku: string;
  barcode: string | null;
  name: string;
  categoryId: string | null;
  type: string;
  sellingPrice: Prisma.Decimal;
  averageCost: Prisma.Decimal;
  trackStock: boolean;
  isSerialTracked: boolean;
  defaultReorderLevel: number;
  commissionRate: Prisma.Decimal | null;
  commissionType: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  category_id: string | null;
  category_name: string | null;
  rank: number;
  name_similarity: number;
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateProductDto, userId: string, ip?: string) {
    const data = await this.normalize(companyId, dto);

    // Generate a real EAN-13 only when the client didn't supply a
    // manufacturer barcode - collision is astronomically unlikely (10
    // random digits per company) but bounded-retry anyway, same pattern as
    // CompaniesService's slug generation, not a new mechanism.
    for (let attempt = 0; attempt < MAX_BARCODE_ATTEMPTS; attempt++) {
      const barcode = data.barcode ?? generateEan13();

      try {
        return await this.prisma.$transaction(async (tx) => {
          const product = await tx.product.create({
            data: { companyId, ...data, barcode } as Prisma.ProductUncheckedCreateInput,
          });
          await recordAudit(tx, {
            companyId,
            userId,
            action: 'product.create',
            entityType: 'Product',
            entityId: product.id,
            after: product,
            ipAddress: ip,
          });
          return product;
        });
      } catch (e) {
        const generatedBarcode = !data.barcode;
        if (generatedBarcode && isUniqueViolation(e, 'products_companyId_barcode_key') && attempt < MAX_BARCODE_ATTEMPTS - 1) {
          continue; // try a freshly generated barcode
        }
        throw e;
      }
    }

    throw new Error('Could not generate a unique barcode');
  }

  async list(companyId: string, query: ListProductsQueryDto) {
    if (query.search) {
      return this.searchByText(companyId, query);
    }

    const where: Prisma.ProductWhereInput = {
      companyId,
      isActive: query.isActive ?? true,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: { category: { select: { id: true, name: true } } },
        orderBy: { name: 'asc' },
        skip: query.skip,
        take: query.take,
      }),
      this.prisma.product.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  /**
   * Postgres-native full-text search: ranked by `searchVector` (a generated
   * tsvector over name/sku/barcode, see the migration), falling back to
   * `pg_trgm` similarity on name for typo tolerance when the tsquery itself
   * matches nothing (e.g. "usb cabel" still finds "USB Cable"). No external
   * API, no embedding cost/latency.
   *
   * Raw SQL, parameterized via Prisma.sql - never string-interpolated.
   * Shaped to match the plain findMany() path's response exactly (same
   * fields, same { category: {id, name} | null } shape) so callers see one
   * consistent Product shape regardless of whether `search` was used.
   */
  private async searchByText(companyId: string, query: ListProductsQueryDto) {
    const isActive = query.isActive ?? true;
    const categoryFilter = query.categoryId
      ? Prisma.sql`AND p."categoryId" = ${query.categoryId}::uuid`
      : Prisma.sql``;
    const matchClause = Prisma.sql`(
      p."searchVector" @@ plainto_tsquery('english', ${query.search})
      OR similarity(p."name", ${query.search}) > 0.2
    )`;

    // Explicit column list, not p.* - the raw tsvector value in
    // "searchVector" can't be deserialized by the driver adapter and isn't
    // needed in the response anyway.
    const rows = await this.prisma.$queryRaw<ProductSearchRow[]>`
      SELECT p.id, p."companyId", p.sku, p.barcode, p.name, p."categoryId", p.type,
             p."sellingPrice", p."averageCost", p."trackStock", p."isSerialTracked",
             p."defaultReorderLevel", p."commissionRate", p."commissionType",
             p."isActive", p."createdAt", p."updatedAt",
             c.id AS category_id, c.name AS category_name,
             ts_rank(p."searchVector", plainto_tsquery('english', ${query.search})) AS rank,
             similarity(p."name", ${query.search}) AS name_similarity
      FROM products p
      LEFT JOIN categories c ON c.id = p."categoryId"
      WHERE p."companyId" = ${companyId}::uuid
        AND p."isActive" = ${isActive}
        ${categoryFilter}
        AND ${matchClause}
      ORDER BY rank DESC, name_similarity DESC, p.name ASC
      LIMIT ${query.take} OFFSET ${query.skip}
    `;

    const countResult = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count
      FROM products p
      WHERE p."companyId" = ${companyId}::uuid
        AND p."isActive" = ${isActive}
        ${categoryFilter}
        AND ${matchClause}
    `;

    const data = rows.map(({ category_id, category_name, rank, name_similarity, ...product }) => ({
      ...product,
      category: category_id ? { id: category_id, name: category_name } : null,
    }));

    return { data, total: Number(countResult[0].count), skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, id: string) {
    const product = await this.prisma.product.findFirst({ where: { id, companyId } });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  // Deliberately does not filter on isActive - the POS should be able to
  // say "this product is deactivated" rather than "unknown barcode".
  async findByBarcode(companyId: string, barcode: string) {
    const product = await this.prisma.product.findFirst({ where: { companyId, barcode } });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async update(companyId: string, id: string, dto: UpdateProductDto, userId: string, ip?: string) {
    const before = await this.prisma.product.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException('Product not found');

    const data = await this.normalize(companyId, dto, before);

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.update({ where: { id }, data });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'product.update',
        entityType: 'Product',
        entityId: id,
        before,
        after: product,
        ipAddress: ip,
      });
      return product;
    });
  }

  async remove(companyId: string, id: string, userId: string, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id, companyId },
        select: {
          id: true,
          _count: {
            select: {
              inventory: true,
              stockMovements: true,
              stockReservations: true,
              stockUnits: true,
              stockAdjustmentLines: true,
              purchaseReceiptLines: true,
              stockTransferLines: true,
              orderLines: true,
              saleLines: true,
              refundItems: true,
            },
          },
        },
      });
      if (!product) throw new NotFoundException('Product not found');

      const references = Object.fromEntries(Object.entries(product._count).filter(([, count]) => count > 0));
      if (Object.keys(references).length > 0) {
        throw new ConflictException({
          code: 'PRODUCT_IN_USE',
          message: 'Deactivate it instead (PATCH isActive: false).',
          references,
        });
      }

      await tx.product.delete({ where: { id } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'product.delete',
        entityType: 'Product',
        entityId: id,
        ipAddress: ip,
      });
    });
  }

  /** Cross-field rules a DTO can't express cleanly, plus category/defaults that need a DB read. */
  private async normalize(
    companyId: string,
    dto: CreateProductDto | UpdateProductDto,
    existing?: { type: string; trackStock: boolean; isSerialTracked: boolean },
  ) {
    const data: Record<string, unknown> = { ...dto };

    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({ where: { id: dto.categoryId, companyId } });
      if (!category) throw new BadRequestException('Category not found');
    }

    const type = (dto as CreateProductDto).type ?? existing?.type;
    if (type === 'SERVICE') {
      data.trackStock = false;
      data.isSerialTracked = false;
    } else {
      const trackStock = dto.trackStock ?? existing?.trackStock ?? true;
      const isSerialTracked = dto.isSerialTracked ?? existing?.isSerialTracked ?? false;
      if (isSerialTracked && !trackStock) {
        throw new BadRequestException('isSerialTracked requires trackStock');
      }
    }

    const hasRate = dto.commissionRate !== undefined;
    const hasType = dto.commissionType !== undefined;
    if (hasRate !== hasType) {
      throw new BadRequestException('commissionRate and commissionType must be set together');
    }
    if (dto.commissionType === 'PERCENT' && dto.commissionRate !== undefined && dto.commissionRate > 100) {
      throw new BadRequestException('commissionRate cannot exceed 100 for a PERCENT type');
    }

    if (!existing && dto.defaultReorderLevel === undefined) {
      const settings = await this.prisma.companySettings.findUnique({ where: { companyId } });
      data.defaultReorderLevel = settings?.defaultReorderLevel ?? 5;
    }

    return data;
  }
}
