import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { DayCloseService } from './day-close.service';
import { PreviewDayQueryDto } from './dto/preview-day.query.dto';
import { CloseDayDto } from './dto/close-day.dto';
import { ListDayClosesQueryDto } from './dto/list-day-closes.query.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('day-closes')
export class DayCloseController {
  constructor(private readonly dayClose: DayCloseService) {}

  @Get('preview')
  preview(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: PreviewDayQueryDto) {
    return this.dayClose.preview(companyId, user, query);
  }

  @Post('close')
  @RequirePermissions('day.close')
  close(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CloseDayDto) {
    return this.dayClose.close(companyId, user, dto, ip);
  }

  @Get()
  list(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Query() query: ListDayClosesQueryDto) {
    return this.dayClose.list(companyId, user, query);
  }

  @Get(':id')
  findOne(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @Param('id') id: string) {
    return this.dayClose.findOne(companyId, user, id);
  }
}
