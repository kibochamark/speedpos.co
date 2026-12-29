import { Controller, Get, Query } from '@nestjs/common';
import { AuditLogsService } from './audit-logs.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.query.dto';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';

@Controller('audit-logs')
@RequirePermissions('audit.view')
export class AuditLogsController {
  constructor(private readonly auditLogs: AuditLogsService) {}

  @Get()
  list(@CompanyId() companyId: string, @Query() query: ListAuditLogsQueryDto) {
    return this.auditLogs.list(companyId, query);
  }
}
