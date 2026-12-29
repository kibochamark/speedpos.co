import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListStockAdjustmentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  shopId?: string;

  @IsOptional()
  @IsIn(['DRAFT', 'APPROVED'])
  status?: 'DRAFT' | 'APPROVED';

  // The who-did-it filters.
  @IsOptional()
  @IsUUID()
  performedById?: string;

  @IsOptional()
  @IsUUID()
  approvedById?: string;
}
