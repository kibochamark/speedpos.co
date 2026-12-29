import { IsBoolean, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';

const MAX_MONEY = 99_999_999_999.99;
const TYPES = ['INDIVIDUAL', 'BUSINESS'] as const;

export class CreateCustomerDto {
  @IsOptional()
  @IsIn(TYPES)
  type?: (typeof TYPES)[number];

  @IsString()
  @Length(1, 160)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 160)
  businessName?: string;

  @IsString()
  phone!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  taxPin?: string;

  @IsOptional()
  @IsBoolean()
  isCreditCustomer?: boolean;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_MONEY)
  creditLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  creditTermsDays?: number;
}
