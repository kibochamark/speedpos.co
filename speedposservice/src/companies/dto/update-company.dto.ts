import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { CompanyStatus } from 'generated/prisma/enums';

// Hand-written, not PartialType(CreateCompanyDto) - this is a different set
// of fields (no slug, no shop fields; those aren't editable here).
export class UpdateCompanyDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  // Soft delete: SUSPENDED locks out every member (see resolveClaims) without
  // touching a single row of their data. Same company.manage permission as
  // the rest of this endpoint - no separate route.
  @IsOptional()
  @IsEnum(CompanyStatus)
  status?: CompanyStatus;
}
