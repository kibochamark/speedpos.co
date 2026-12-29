import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../common/audit';
import { CreateDiscountRateDto } from './dto/create-discount-rate.dto';
import { UpdateDiscountRateDto } from './dto/update-discount-rate.dto';
import { ListDiscountRatesQueryDto } from './dto/list-discount-rates.query.dto';

@Injectable()
export class DiscountsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateDiscountRateDto, userId: string, ip?: string) {
    this.assertValueWithinMax(dto.value, dto.maxValue);

    return this.prisma.$transaction(async (tx) => {
      const rate = await tx.discountRate.create({ data: { companyId, ...dto } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'discountRate.create',
        entityType: 'DiscountRate',
        entityId: rate.id,
        after: rate,
        ipAddress: ip,
      });
      return rate;
    });
  }

  async list(companyId: string, query: ListDiscountRatesQueryDto) {
    const where = { companyId, isActive: query.isActive ?? true };

    const [data, total] = await Promise.all([
      this.prisma.discountRate.findMany({ where, orderBy: { name: 'asc' }, skip: query.skip, take: query.take }),
      this.prisma.discountRate.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async findOne(companyId: string, id: string) {
    const rate = await this.prisma.discountRate.findFirst({ where: { id, companyId } });
    if (!rate) throw new NotFoundException('Discount rate not found');
    return rate;
  }

  async update(companyId: string, id: string, dto: UpdateDiscountRateDto, userId: string, ip?: string) {
    const before = await this.prisma.discountRate.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException('Discount rate not found');

    this.assertValueWithinMax(
      dto.value ?? Number(before.value),
      dto.maxValue !== undefined ? dto.maxValue : before.maxValue !== null ? Number(before.maxValue) : undefined,
    );

    return this.prisma.$transaction(async (tx) => {
      const rate = await tx.discountRate.update({ where: { id }, data: dto });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'discountRate.update',
        entityType: 'DiscountRate',
        entityId: id,
        before,
        after: rate,
        ipAddress: ip,
      });
      return rate;
    });
  }

  private assertValueWithinMax(value: number, maxValue: number | undefined) {
    if (maxValue !== undefined && maxValue < value) {
      throw new BadRequestException('maxValue cannot be less than value');
    }
  }
}
