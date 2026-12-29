import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListDayClosesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  shopId?: string;
}
