import { IsEnum, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { RateType } from 'generated/prisma/enums';

const MAX_RATE_VALUE = 99_999_999.99;

export class CreateDiscountRateDto {
  @IsString()
  @Length(1, 100)
  name!: string;

  @IsEnum(RateType)
  type!: RateType;

  // The standard amount discount.apply alone can grant (% or flat, per `type`).
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_RATE_VALUE)
  value!: number;

  // The ceiling even discount.override can't cross. Omit for a fixed, non-negotiable rate.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_RATE_VALUE)
  maxValue?: number;
}
