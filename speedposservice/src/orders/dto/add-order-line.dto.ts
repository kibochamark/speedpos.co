import { IsBoolean, IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

export class AddOrderLineDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  // Defaults to Product.sellingPrice when omitted.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_MONEY)
  unitPrice?: number;

  @IsOptional()
  @IsBoolean()
  isUpsell?: boolean;

  // Who gets commission credit for this line, if it's an upsell - defaults
  // to the caller when isUpsell is true and this is omitted.
  @IsOptional()
  @IsUUID()
  soldById?: string;

  @IsOptional()
  @IsUUID()
  discountRateId?: string;

  // Omit to just take the referenced policy's standard amount.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_MONEY)
  discountAmount?: number;
}
