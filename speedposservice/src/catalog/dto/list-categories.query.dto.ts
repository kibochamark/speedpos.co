import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';
import { ToOptionalBoolean } from '../../common/dto/transforms';

export class ListCategoriesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @ToOptionalBoolean()
  rootOnly?: boolean;
}
