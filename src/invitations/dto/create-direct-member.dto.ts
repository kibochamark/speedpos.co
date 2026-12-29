import { IsEmail, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateDirectMemberDto {
  @IsEmail()
  email!: string;

  @IsString()
  name!: string;

  @IsUUID()
  roleId!: string;

  // Omit to have one generated and returned in the response instead.
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}
