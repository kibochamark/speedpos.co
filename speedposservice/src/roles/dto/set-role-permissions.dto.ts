import { IsArray, IsString } from 'class-validator';

// Replaces the role's full permission set - not an add/remove, the whole list.
export class SetRolePermissionsDto {
  @IsArray()
  @IsString({ each: true })
  permissionKeys!: string[];
}
