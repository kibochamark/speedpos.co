import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommonService } from '../common/common.service';
import { recordAudit } from '../common/audit';
import { assertCanGrantRole } from '../common/role-grant';
import { generateInviteToken, hashInviteToken, generateTemporaryPassword } from '../common/invite-token';
import { sendEmail, inviteEmailHtml } from '../common/email';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { ListInvitationsQueryDto } from './dto/list-invitations.query.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateDirectMemberDto } from './dto/create-direct-member.dto';

const INVITATION_TTL_DAYS = 7;

const INVITATION_SELECT = {
  id: true,
  email: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
  role: { select: { id: true, name: true } },
  invitedBy: { select: { id: true, user: { select: { email: true, name: true } } } },
} as const;

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly common: CommonService,
  ) {}

  async create(
    companyId: string,
    inviterMembershipId: string,
    inviterPermissions: string[],
    dto: CreateInvitationDto,
    userId: string,
    ip?: string,
  ) {
    await assertCanGrantRole(this.prisma, companyId, dto.roleId, inviterPermissions);

    const { rawToken, tokenHash } = generateInviteToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invitation.create({
        data: { companyId, email: dto.email, roleId: dto.roleId, tokenHash, expiresAt, invitedById: inviterMembershipId },
        select: INVITATION_SELECT,
      });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'invitation.create',
        entityType: 'Invitation',
        entityId: created.id,
        after: { email: dto.email, roleId: dto.roleId },
        ipAddress: ip,
      });
      return created;
    });

    const company = await this.prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } });
    const acceptUrl = `${process.env.FRONTEND_URL}/accept-invite?token=${rawToken}`;
    await sendEmail({
      to: dto.email,
      subject: `You're invited to join ${company.name} on SpeedPOS`,
      html: inviteEmailHtml(company.name, invitation.role.name, acceptUrl),
      text: `You're invited to join ${company.name} on SpeedPOS as ${invitation.role.name}: ${acceptUrl}`,
    });

    return invitation;
  }

  /**
   * The no-email-required path: an admin hands the employee their login
   * directly (useful when they share one machine, or the employee has no
   * reliable email access). Skips the invite/accept token flow entirely -
   * the membership is created immediately.
   *
   * For a brand-new email, a Better Auth account is created with the given
   * (or a freshly generated) password, returned exactly once in the
   * response - it is never stored by this service and the caller must relay
   * it to the employee themselves. For an email that already has an
   * account, no password is created or returned (that person already knows
   * their own); only the membership is added.
   */
  async createDirect(companyId: string, inviterPermissions: string[], dto: CreateDirectMemberDto, userId: string, ip?: string) {
    await assertCanGrantRole(this.prisma, companyId, dto.roleId, inviterPermissions);

    let account = await this.prisma.user.findUnique({ where: { email: dto.email } });
    let temporaryPassword: string | undefined;

    if (!account) {
      temporaryPassword = dto.password ?? generateTemporaryPassword();
      const result = await this.common.signUpUser(dto.email, temporaryPassword, dto.name);
      if (!result.ok || !result.userId) {
        throw new ConflictException('Could not create this account - the email may already be registered');
      }
      account = await this.prisma.user.findUniqueOrThrow({ where: { id: result.userId } });
    }

    const existing = await this.prisma.membership.findFirst({ where: { userId: account.id, companyId, isActive: true } });
    if (existing) throw new ConflictException({ code: 'ALREADY_MEMBER', message: 'This person is already a member of this company' });

    const membership = await this.prisma.$transaction(async (tx) => {
      const created = await tx.membership.create({
        data: { userId: account!.id, companyId, roleId: dto.roleId, allShops: false, isActive: true },
        include: { role: { select: { id: true, name: true } } },
      });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'membership.create.direct',
        entityType: 'Membership',
        entityId: created.id,
        after: { email: dto.email, roleId: dto.roleId },
        ipAddress: ip,
      });
      return created;
    });

    return { membership, temporaryPassword };
  }

  async list(companyId: string, query: ListInvitationsQueryDto) {
    const now = new Date();
    const statusWhere =
      query.status === 'PENDING'
        ? { acceptedAt: null, expiresAt: { gt: now } }
        : query.status === 'ACCEPTED'
          ? { acceptedAt: { not: null } }
          : query.status === 'EXPIRED'
            ? { acceptedAt: null, expiresAt: { lte: now } }
            : {};

    const where = { companyId, ...statusWhere };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.invitation.findMany({ where, select: INVITATION_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.invitation.count({ where }),
    ]);

    return { data, total, skip: query.skip, take: query.take };
  }

  async revoke(companyId: string, id: string, userId: string, ip?: string) {
    const invitation = await this.prisma.invitation.findFirst({ where: { id, companyId } });
    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.acceptedAt) throw new ConflictException('This invitation has already been accepted and cannot be revoked');

    await this.prisma.$transaction(async (tx) => {
      await tx.invitation.delete({ where: { id } });
      await recordAudit(tx, {
        companyId,
        userId,
        action: 'invitation.revoke',
        entityType: 'Invitation',
        entityId: id,
        before: { email: invitation.email },
        ipAddress: ip,
      });
    });
  }

  async accept(userId: string, userEmail: string, dto: AcceptInvitationDto, ip?: string) {
    const tokenHash = hashInviteToken(dto.token);
    const invitation = await this.prisma.invitation.findUnique({ where: { tokenHash } });
    // Deliberately the same generic message for "no such token" as for
    // other failure modes below is NOT done here - unlike a password reset,
    // there's no timing-attack concern in revealing an invitation's state
    // to someone who already possesses its (unguessable) token.
    if (!invitation) throw new NotFoundException('Invalid invitation link');
    if (invitation.acceptedAt) throw new ConflictException('This invitation has already been accepted');
    if (invitation.expiresAt < new Date()) throw new ConflictException('This invitation has expired');
    if (invitation.email.toLowerCase() !== userEmail.toLowerCase()) {
      throw new ForbiddenException('This invitation was sent to a different email address');
    }

    const existing = await this.prisma.membership.findFirst({
      where: { userId, companyId: invitation.companyId, isActive: true },
    });
    if (existing) throw new ConflictException({ code: 'ALREADY_MEMBER', message: 'You are already a member of this company' });

    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.membership.create({
        data: { userId, companyId: invitation.companyId, roleId: invitation.roleId, allShops: false, isActive: true },
      });
      await tx.invitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
      await recordAudit(tx, {
        companyId: invitation.companyId,
        userId,
        action: 'invitation.accept',
        entityType: 'Membership',
        entityId: membership.id,
        after: membership,
        ipAddress: ip,
      });
      return { membership, tokenRefreshRequired: true };
    });
  }
}
