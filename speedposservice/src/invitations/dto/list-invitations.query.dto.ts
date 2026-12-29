import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListInvitationsQueryDto extends PaginationQueryDto {
  // Derived from acceptedAt/expiresAt, not a stored column - no filter
  // shows every invitation ever sent.
  @IsOptional()
  @IsIn(['PENDING', 'ACCEPTED', 'EXPIRED'])
  status?: 'PENDING' | 'ACCEPTED' | 'EXPIRED';
}
