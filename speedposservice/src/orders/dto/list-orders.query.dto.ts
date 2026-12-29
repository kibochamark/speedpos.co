import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

const ORDER_STATUSES = ['OPEN', 'PENDING', 'EXPIRED', 'CANCELLED', 'COMPLETED'] as const;

export class ListOrdersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  shopId?: string;

  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: (typeof ORDER_STATUSES)[number];

  @IsOptional()
  @IsUUID()
  customerId?: string;
}
