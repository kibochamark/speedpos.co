import { IsNumber, IsString, Length, Max, Min } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

export class WriteOffDebtDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONEY)
  amount!: number;

  @IsString()
  @Length(1, 500)
  reason!: string;
}
