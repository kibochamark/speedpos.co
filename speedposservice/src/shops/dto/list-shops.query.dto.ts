import { IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';
import { ToOptionalBoolean } from '../../common/dto/transforms';

export class ListShopsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ToOptionalBoolean()
  isActive?: boolean;
}
