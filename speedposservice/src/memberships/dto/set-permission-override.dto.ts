import { IsBoolean, IsString } from 'class-validator';

export class SetPermissionOverrideDto {
  @IsString()
  permissionKey!: string;

  @IsBoolean()
  allow!: boolean;
}
