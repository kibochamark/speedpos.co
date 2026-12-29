import { IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';
import { ToOptionalBoolean } from '../../common/dto/transforms';

export class ListProductsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  // Defaults to true in the service when omitted - the POS browse case
  // dominates; pass ?isActive=false to see archived items.
  @IsOptional()
  @ToOptionalBoolean()
  isActive?: boolean;
}
