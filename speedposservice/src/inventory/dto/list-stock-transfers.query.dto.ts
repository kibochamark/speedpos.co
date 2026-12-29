import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListStockTransfersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  fromShopId?: string;

  @IsOptional()
  @IsUUID()
  toShopId?: string;

  @IsOptional()
  @IsIn(['DRAFT', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'])
  status?: 'DRAFT' | 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED';

  // The who-did-it filters.
  @IsOptional()
  @IsUUID()
  initiatedById?: string;

  @IsOptional()
  @IsUUID()
  receivedById?: string;
}
