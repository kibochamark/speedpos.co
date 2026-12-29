import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsNumber, IsOptional, IsString, IsUUID, Max, Min, ValidateNested } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

export class CloseDayAccountDto {
  @IsUUID()
  accountId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_MONEY)
  countedBalance!: number;

  // Required when the counted figure doesn't match expected - that's the
  // whole point of recording a variance instead of absorbing it silently.
  @IsOptional()
  @IsString()
  varianceNote?: string;
}

export class CloseDayDto {
  @IsUUID()
  shopId!: string;

  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CloseDayAccountDto)
  accounts!: CloseDayAccountDto[];

  @IsOptional()
  @IsString()
  notes?: string;
}
