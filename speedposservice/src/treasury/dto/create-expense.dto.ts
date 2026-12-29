import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

export class CreateExpenseDto {
  @IsUUID()
  shopId!: string;

  @IsString()
  @Length(1, 100)
  category!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONEY)
  amount!: number;

  @IsUUID()
  paidFromAccountId!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;

  @IsOptional()
  @IsDateString()
  businessDate?: string;
}
