import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';

const WRITE_OFF_REASONS = ['DAMAGED', 'WRITE_OFF', 'INTERNAL_USE'] as const;
export type WriteOffReason = (typeof WRITE_OFF_REASONS)[number];

export class CreateStockMovementDto {
  @IsUUID()
  shopId!: string;

  @IsUUID()
  productId!: string;

  // Positive magnitude - the server applies the sign (always negative for
  // these three reasons).
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsIn(WRITE_OFF_REASONS)
  reason!: WriteOffReason;

  // For a specific serial unit - quantity must be 1 and the unit must
  // belong to this shop/product (checked in the service, needs a DB read).
  @IsOptional()
  @IsUUID()
  stockUnitId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  note?: string;

  @IsOptional()
  @IsDateString()
  businessDate?: string;
}
