import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListInventoryQueryDto extends PaginationQueryDto {
  @IsUUID()
  shopId!: string;

  @IsOptional()
  @IsUUID()
  productId?: string;
}
