import { IsArray, IsOptional, IsString, Length } from 'class-validator';

export class CreateRoleDto {
  @IsString()
  @Length(1, 100)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;

  // May be empty - a role with no permissions yet is a legitimate starting point.
  @IsArray()
  @IsString({ each: true })
  permissionKeys!: string[];
}
