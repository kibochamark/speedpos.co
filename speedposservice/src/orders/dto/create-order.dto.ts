import { IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class CreateOrderDto {
  @IsUUID()
  shopId!: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  label?: string;
}
