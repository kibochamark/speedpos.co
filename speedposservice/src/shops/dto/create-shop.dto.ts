import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

export class CreateShopDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  // Upper-cased so "cbd" and "CBD" collide rather than becoming two
  // near-identical shops (the unique index is case-sensitive).
  @IsString()
  @Length(1, 20)
  @Matches(/^[A-Za-z0-9_-]+$/)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  code!: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  phone?: string;
}
