import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class UpdateMembershipDto {
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  allShops?: boolean;
}
