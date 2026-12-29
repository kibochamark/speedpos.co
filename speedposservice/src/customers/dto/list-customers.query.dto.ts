import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';
import { ToOptionalBoolean } from '../../common/dto/transforms';

export class ListCustomersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @ToOptionalBoolean()
  isActive?: boolean;

  @IsOptional()
  @ToOptionalBoolean()
  isCreditCustomer?: boolean;
}
