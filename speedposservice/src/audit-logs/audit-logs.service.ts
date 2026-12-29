import { Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.query.dto';

const AUDIT_LOG_SELECT = {
  id: true,
  companyId: true,
  shopId: true,
  userId: true,
  action: true,
  entityType: true,
  entityId: true,
  before: true,
  after: true,
  ipAddress: true,
  createdAt: true,
} as const;

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The missing read side of recordAudit() (src/common/audit.ts) - that's
   * write-only. AuditLog.userId is a soft reference to Better Auth's User.id
   * (deliberately not a Prisma relation, see audit.prisma), so "who" can't be
   * joined in the query - batch-fetched afterward and merged in, keyed by
   * the distinct userIds on this page only.
   */
  async list(companyId: string, query: ListAuditLogsQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      companyId,
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.from || query.to
        ? { createdAt: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, select: AUDIT_LOG_SELECT, orderBy: { createdAt: 'desc' }, skip: query.skip, take: query.take }),
      this.prisma.auditLog.count({ where }),
    ]);

    const userIds = [...new Set(rows.map((r) => r.userId))];
    const users = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true, name: true } });
    const usersById = new Map(users.map((u) => [u.id, u]));

    const data = rows.map(({ userId, ...row }) => ({
      ...row,
      userId,
      user: usersById.get(userId) ? { email: usersById.get(userId)!.email, name: usersById.get(userId)!.name } : null,
    }));

    return { data, total, skip: query.skip, take: query.take };
  }
}
