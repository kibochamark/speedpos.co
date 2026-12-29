import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Max, Min, ValidateNested } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

// Same CASH/MPESA-only domain as completing a sale - a repayment settles
// real debt with real money; CREDIT isn't a valid way to pay down credit.
export class RepaymentPaymentEntryDto {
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

export class RepaymentAllocationDto {
  @IsUUID()
  saleId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONEY)
  amount!: number;
}

export class CreateCreditRepaymentDto {
  @IsUUID()
  customerId!: string;

  @IsUUID()
  shopId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RepaymentPaymentEntryDto)
  payments!: RepaymentPaymentEntryDto[];

  // Omit to auto-allocate oldest-unpaid-credit-sale-first.
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RepaymentAllocationDto)
  allocations?: RepaymentAllocationDto[];

  @IsOptional()
  @IsString()
  note?: string;
}
