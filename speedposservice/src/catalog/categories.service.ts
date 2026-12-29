import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { ListCategoriesQueryDto } from './dto/list-categories.query.dto';

const MAX_ANCESTOR_DEPTH = 16;

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateCategoryDto, userId: string, ip?: string) {
    if (dto.parentId) await this.assertParentInCompany(companyId, dto.parentId);

    return this.prisma.$transaction(async (tx) => {
      const category = await tx.category.create({ data: { companyId, ...dto } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'category.create',
        entityType: 'Category',
        entityId: category.id,
        after: category,
        ipAddress: ip,
      });
      return category;
    });
  }

  async list(companyId: string, query: ListCategoriesQueryDto) {
    const where = {
      companyId,
      ...(query.rootOnly ? { parentId: null } : {}),
      ...(query.parentId ? { parentId: query.parentId } : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.category.findMany({
        where,
        include: { _count: { select: { products: true, children: true } } },
        orderBy: { name: 'asc' },
        skip: query.skip,
        take: query.take,
      }),
      this.prisma.category.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, id: string) {
    const category = await this.prisma.category.findFirst({
      where: { id, companyId },
      include: { _count: { select: { products: true, children: true } } },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async update(companyId: string, id: string, dto: UpdateCategoryDto, userId: string, ip?: string) {
    const before = await this.prisma.category.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException('Category not found');

    if (dto.parentId) {
      if (dto.parentId === id) throw new BadRequestException('A category cannot be its own parent');
      await this.assertParentInCompany(companyId, dto.parentId);
      await this.assertNoCycle(id, dto.parentId);
    }

    return this.prisma.$transaction(async (tx) => {
      const category = await tx.category.update({ where: { id }, data: dto });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'category.update',
        entityType: 'Category',
        entityId: id,
        before,
        after: category,
        ipAddress: ip,
      });
      return category;
    });
  }

  async remove(companyId: string, id: string, userId: string, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const category = await tx.category.findFirst({
        where: { id, companyId },
        select: { id: true, _count: { select: { products: true, children: true } } },
      });
      if (!category) throw new NotFoundException('Category not found');

      const { products, children } = category._count;
      if (products > 0 || children > 0) {
        throw new ConflictException({
          code: 'CATEGORY_IN_USE',
          message: 'Reassign or remove its products and sub-categories first.',
          products,
          children,
        });
      }

      await tx.category.delete({ where: { id } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'category.delete',
        entityType: 'Category',
        entityId: id,
        ipAddress: ip,
      });
    });
  }

  private async assertParentInCompany(companyId: string, parentId: string) {
    const parent = await this.prisma.category.findFirst({ where: { id: parentId, companyId } });
    if (!parent) throw new BadRequestException('Parent category not found');
  }

  /** Category is self-referential with no cycle protection in the schema - walk the new parent's ancestor chain and reject if `id` appears in it. */
  private async assertNoCycle(id: string, newParentId: string) {
    let currentId = newParentId;
    for (let hops = 0; hops < MAX_ANCESTOR_DEPTH; hops++) {
      if (currentId === id) {
        throw new ConflictException('That would create a category loop');
      }
      const current = await this.prisma.category.findUnique({ where: { id: currentId }, select: { parentId: true } });
      if (!current?.parentId) return;
      currentId = current.parentId;
    }
    throw new ConflictException('Category hierarchy is too deep to verify');
  }
}
