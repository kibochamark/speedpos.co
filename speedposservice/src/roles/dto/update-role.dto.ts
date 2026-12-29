import { IsOptional, IsString, Length } from 'class-validator';

// Metadata only - permissions are changed through PUT /v1/roles/:id/permissions instead.
export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;
}
