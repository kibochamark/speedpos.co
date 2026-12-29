import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { ListSuppliersQueryDto } from './dto/list-suppliers.query.dto';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateSupplierDto, userId: string, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.create({ data: { companyId, ...dto } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'supplier.create',
        entityType: 'Supplier',
        entityId: supplier.id,
        after: supplier,
        ipAddress: ip,
      });
      return supplier;
    });
  }

  async list(companyId: string, query: ListSuppliersQueryDto) {
    const where = {
      companyId,
      isActive: query.isActive ?? true,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' as const } },
              { phone: { contains: query.search } },
              { email: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({ where, orderBy: { name: 'asc' }, skip: query.skip, take: query.take }),
      this.prisma.supplier.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, id: string) {
    const supplier = await this.prisma.supplier.findFirst({ where: { id, companyId } });
    if (!supplier) throw new NotFoundException('Supplier not found');
    return supplier;
  }

  async update(companyId: string, id: string, dto: UpdateSupplierDto, userId: string, ip?: string) {
    const before = await this.prisma.supplier.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException('Supplier not found');

    return this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.update({ where: { id }, data: dto });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'supplier.update',
        entityType: 'Supplier',
        entityId: id,
        before,
        after: supplier,
        ipAddress: ip,
      });
      return supplier;
    });
  }

  // Unlike Product, the DB gives no backstop here
  // (PurchaseReceipt.supplier is onDelete: SetNull) - this check is the only
  // thing standing between a delete and a receipt silently losing its
  // supplier attribution.
  async remove(companyId: string, id: string, userId: string, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findFirst({
        where: { id, companyId },
        select: { id: true, _count: { select: { purchaseReceipts: true } } },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');

      if (supplier._count.purchaseReceipts > 0) {
        throw new ConflictException({
          code: 'SUPPLIER_IN_USE',
          message: 'Deactivate it instead (PATCH isActive: false).',
          purchaseReceipts: supplier._count.purchaseReceipts,
        });
      }

      await tx.supplier.delete({ where: { id } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'supplier.delete',
        entityType: 'Supplier',
        entityId: id,
        ipAddress: ip,
      });
    });
  }
}
