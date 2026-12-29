import { IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;

export class CreateAccountTransferDto {
  @IsUUID()
  fromAccountId!: string;

  @IsUUID()
  toAccountId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_MONEY)
  amount!: number;

  @IsOptional()
  @IsString()
  reference?: string;
}
