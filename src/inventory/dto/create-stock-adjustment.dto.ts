import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsInt, IsOptional, IsString, IsUUID, Length, Min, ValidateNested } from 'class-validator';

export class CreateStockAdjustmentLineDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @Min(0)
  countedQty!: number;
}

export class CreateStockAdjustmentDto {
  @IsUUID()
  shopId!: string;

  @IsString()
  @Length(1, 200)
  reason!: string;

  // Defaults to today in the service when omitted.
  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateStockAdjustmentLineDto)
  lines!: CreateStockAdjustmentLineDto[];
}
