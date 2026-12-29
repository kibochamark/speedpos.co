import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

const STATUSES = ['ACCRUED', 'APPROVED', 'PAID', 'CANCELLED'] as const;

export class ListCommissionEntriesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  shopId?: string;

  // Ignored (silently replaced with the caller's own) unless they hold
  // commission.manage - see CommissionService.list().
  @IsOptional()
  @IsUUID()
  membershipId?: string;

  @IsOptional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number];

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
