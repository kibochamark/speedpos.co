import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class PreviewDayQueryDto {
  @IsUUID()
  shopId!: string;

  @IsOptional()
  @IsDateString()
  businessDate?: string;
}
