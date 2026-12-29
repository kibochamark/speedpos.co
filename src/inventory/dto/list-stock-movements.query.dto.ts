import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { StockMovementReason } from 'generated/prisma/enums';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListStockMovementsQueryDto extends PaginationQueryDto {
  @IsUUID()
  shopId!: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsEnum(StockMovementReason)
  reason?: StockMovementReason;

  // The who-did-it filter.
  @IsOptional()
  @IsUUID()
  performedById?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
