import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateDiscountRateDto } from './create-discount-rate.dto';

export class UpdateDiscountRateDto extends PartialType(CreateDiscountRateDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
