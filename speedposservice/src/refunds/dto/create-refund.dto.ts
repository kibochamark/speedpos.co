import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min, ValidateNested } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

export class RefundItemDto {
  @IsUUID()
  saleLineId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsIn(['RESTOCK', 'WRITE_OFF'])
  disposition!: 'RESTOCK' | 'WRITE_OFF';

  // Required for a serial-tracked line - which exact unit came back.
  @IsOptional()
  @IsUUID()
  stockUnitId?: string;
}

// CASH/MPESA only - same domain as every other till payment. Omitted
// entirely when the underlying sale is type CREDIT: that refund adjusts the
// customer's ledger instead of paying out real money (see RefundsService).
export class RefundPaymentEntryDto {
  @IsIn(['CASH', 'MPESA'])
  method!: 'CASH' | 'MPESA';

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONEY)
  amount!: number;

  @IsOptional()
  @IsString()
  reference?: string;
}

export class CreateRefundDto {
  @IsUUID()
  saleId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RefundItemDto)
  items!: RefundItemDto[];

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_MONEY)
  agreedAmount!: number;

  @IsString()
  @Length(1, 500)
  reason!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RefundPaymentEntryDto)
  payments?: RefundPaymentEntryDto[];
}
