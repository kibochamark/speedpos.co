import { IsOptional, IsString, Length } from 'class-validator';

export class CreateCompanyDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  // First shop - no `slug` field here, slugs are server-generated.
  @IsOptional()
  @IsString()
  @Length(2, 120)
  shopName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 20)
  shopCode?: string;

  @IsOptional()
  @IsString()
  shopAddress?: string;

  @IsOptional()
  @IsString()
  shopPhone?: string;
}
