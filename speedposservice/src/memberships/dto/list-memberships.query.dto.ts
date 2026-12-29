import { IsBoolean, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListMembershipsQueryDto extends PaginationQueryDto {
  // Omit to see both active and deactivated members.
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;
}
