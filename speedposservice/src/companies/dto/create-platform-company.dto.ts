import { IsEmail, IsString, Length } from 'class-validator';
import { CreateCompanyDto } from './create-company.dto';

export class CreatePlatformCompanyDto extends CreateCompanyDto {
  @IsEmail()
  adminEmail!: string;

  @IsString()
  @Length(2, 120)
  adminName!: string;
}
