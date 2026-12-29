import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.query.dto';

export class ListAuditLogsQueryDto extends PaginationQueryDto {
  // Better Auth user id (AuditLog.userId), not a Membership id - a soft
  // reference, so plain string, not @IsUUID (Better Auth ids aren't UUIDs).
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsUUID()
  shopId?: string;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsString()
  action?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
