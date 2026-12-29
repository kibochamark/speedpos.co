import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

export class OpeningBalanceDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONEY)
  amount!: number;

  @IsOptional()
  @IsString()
  note?: string;
}
