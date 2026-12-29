import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { ProductType, RateType } from 'generated/prisma/enums';
import { EmptyStringToNull } from '../../common/dto/transforms';

const MAX_MONEY = 99_999_999_999.99;

export class CreateProductDto {
  // Upper-cased so two near-identical SKUs can't coexist by casing alone -
  // the unique index is case-sensitive.
  @IsString()
  @Length(1, 64)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  sku!: string;

  @IsOptional()
  @IsString()
  @Length(1, 64)
  @EmptyStringToNull()
  barcode?: string;

  @IsString()
  @Length(1, 200)
  name!: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsEnum(ProductType)
  type?: ProductType;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_MONEY)
  sellingPrice!: number;

  // Create-only: from Inventory onward this is a moving average maintained
  // by purchase receipts. Omitted from UpdateProductDto on purpose.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_MONEY)
  averageCost?: number;

  @IsOptional()
  @IsBoolean()
  trackStock?: boolean;

  @IsOptional()
  @IsBoolean()
  isSerialTracked?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultReorderLevel?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  commissionRate?: number;

  @IsOptional()
  @IsEnum(RateType)
  commissionType?: RateType;
}
