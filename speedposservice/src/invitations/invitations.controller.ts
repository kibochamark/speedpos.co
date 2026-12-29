import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { InvitationsService } from './invitations.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { ListInvitationsQueryDto } from './dto/list-invitations.query.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateDirectMemberDto } from './dto/create-direct-member.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ClientIp } from '../common/decorators/client-ip.decorator';
import type { AuthClaims } from '../auth/claims.types';

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post()
  @RequirePermissions('user.invite')
  create(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateInvitationDto) {
    return this.invitations.create(companyId, user.membershipId!, user.permissions, dto, user.sub, ip);
  }

  @Post('direct')
  @RequirePermissions('user.invite')
  createDirect(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: CreateDirectMemberDto) {
    return this.invitations.createDirect(companyId, user.permissions, dto, user.sub, ip);
  }

  @Get()
  @RequirePermissions('user.invite')
  list(@CompanyId() companyId: string, @Query() query: ListInvitationsQueryDto) {
    return this.invitations.list(companyId, query);
  }

  @Delete(':id')
  @RequirePermissions('user.invite')
  @HttpCode(204)
  revoke(@CompanyId() companyId: string, @CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Param('id') id: string) {
    return this.invitations.revoke(companyId, id, user.sub, ip);
  }

  // No @RequirePermissions - the invitee is accepting into a NEW company,
  // so they have no permissions there yet. The service's own checks
  // (email match, not expired, not already accepted) are the real gate.
  @Post('accept')
  accept(@CurrentUser() user: AuthClaims, @ClientIp() ip: string, @Body() dto: AcceptInvitationDto) {
    return this.invitations.accept(user.sub, user.email, dto, ip);
  }
}
