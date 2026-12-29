import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsInt, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';

export class CreateStockTransferLineDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  // Required, exactly `quantity` entries, only for a serial-tracked product -
  // checked in the service (needs a DB read), not here.
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serialNumbers?: string[];
}

export class CreateStockTransferDto {
  @IsUUID()
  fromShopId!: string;

  @IsUUID()
  toShopId!: string;

  // Defaults to today in the service when omitted.
  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateStockTransferLineDto)
  lines!: CreateStockTransferLineDto[];
}
