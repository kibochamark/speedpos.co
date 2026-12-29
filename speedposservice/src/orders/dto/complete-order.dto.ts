import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

// CASH/MPESA post to the shop's till (the only two rails shop-provisioning.ts
// actually creates a ShopAccount for). CREDIT posts to the customer's own
// ledger instead - see complete()'s credit-leg handling. CARD/BANK stay
// rejected; no ShopAccount is ever provisioned for them.
export class PaymentEntryDto {
  @IsIn(['CASH', 'MPESA', 'CREDIT'])
  method!: 'CASH' | 'MPESA' | 'CREDIT';

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONEY)
  amount!: number;

  // Required for MPESA, checked in the service (not here) - "a human
  // confirms it and types the reference in".
  @IsOptional()
  @IsString()
  reference?: string;
}

export class CompleteOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PaymentEntryDto)
  payments!: PaymentEntryDto[];
}
