import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateProductDto } from './create-product.dto';

// averageCost: create-only (see CreateProductDto) - letting the API
// overwrite it would corrupt COGS once Inventory maintains it.
// type: immutable - flipping GOOD<->SERVICE after inventory rows exist
// would strand them.
class EditableProductFields extends OmitType(CreateProductDto, ['averageCost', 'type'] as const) {}

export class UpdateProductDto extends PartialType(EditableProductFields) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
