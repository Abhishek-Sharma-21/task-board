import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import {
  AdminAuditAction,
  AdminAuditLog,
} from './entities/admin-audit-log.entity.js';
import type { AdminAuditLogsQueryDto } from './dto/admin-audit-query.dto.js';

export interface AuditLogInput {
  adminId?: string | null;
  adminEmail: string;
  adminName?: string | null;
  action: AdminAuditAction;
  targetType?: string | null;
  targetId?: string | null;
  targetLabel?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

const SECURITY_ACTIONS: AdminAuditAction[] = [
  AdminAuditAction.ADMIN_LOGIN,
  AdminAuditAction.ADMIN_LOGIN_FAILED,
  AdminAuditAction.ADMIN_LOGOUT,
  AdminAuditAction.ADMIN_EMAIL_VERIFIED,
  AdminAuditAction.ADMIN_PROFILE_UPDATED,
  AdminAuditAction.ADMIN_PASSWORD_OTP_SENT,
  AdminAuditAction.ADMIN_PASSWORD_CHANGED,
  AdminAuditAction.ADMIN_SETTINGS_UPDATED,
  AdminAuditAction.ADMIN_AUDIT_LOGS_PURGED,
];

const USER_ACTIONS: AdminAuditAction[] = [
  AdminAuditAction.USER_DEACTIVATED,
  AdminAuditAction.USER_REACTIVATED,
  AdminAuditAction.USER_DELETED,
];

function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

export function extractRequestAuditMeta(request: Request): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  const forwarded = request.headers['x-forwarded-for'];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim()
      : request.ip ?? request.socket?.remoteAddress ?? null;

  const rawUa = request.headers['user-agent'];
  const userAgent =
    typeof rawUa === 'string' && rawUa.trim() ? rawUa.trim().slice(0, 300) : null;

  return {
    ipAddress: rawIp ? rawIp.slice(0, 120) : null,
    userAgent,
  };
}

@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

  constructor(
    @InjectRepository(AdminAuditLog)
    private readonly auditRepo: Repository<AdminAuditLog>,
  ) {}

  async log(entry: AuditLogInput): Promise<void> {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          adminId: entry.adminId ?? null,
          adminEmail: entry.adminEmail.slice(0, 254),
          adminName: entry.adminName ? entry.adminName.slice(0, 120) : null,
          action: entry.action,
          targetType: entry.targetType ? entry.targetType.slice(0, 50) : null,
          targetId: entry.targetId ? entry.targetId.slice(0, 120) : null,
          targetLabel: entry.targetLabel ? entry.targetLabel.slice(0, 255) : null,
          ipAddress: entry.ipAddress ? entry.ipAddress.slice(0, 120) : null,
          userAgent: entry.userAgent ? entry.userAgent.slice(0, 300) : null,
          metadata: entry.metadata ?? null,
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to write admin audit log (${entry.action}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async listLogs(query: AdminAuditLogsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.auditRepo.createQueryBuilder('log');

    if (query.action) {
      qb.andWhere('log.action = :action', { action: query.action });
    }

    if (query.search) {
      const pattern = `%${escapeLike(query.search)}%`;
      qb.andWhere(
        `(log.adminEmail ILIKE :pattern ESCAPE '\\' OR COALESCE(log.adminName, '') ILIKE :pattern ESCAPE '\\' OR COALESCE(log.targetLabel, '') ILIKE :pattern ESCAPE '\\' OR COALESCE(log.ipAddress, '') ILIKE :pattern ESCAPE '\\' OR COALESCE(log.targetId, '') ILIKE :pattern ESCAPE '\\')`,
        { pattern },
      );
    }

    qb.orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const last24hDate = new Date(Date.now() - 86_400_000);

    const [
      [items, total],
      totalAll,
      last24h,
      securityEvents,
      userActions,
    ] = await Promise.all([
      qb.getManyAndCount(),
      this.auditRepo.count(),
      this.auditRepo.count({ where: { createdAt: MoreThanOrEqual(last24hDate) } }),
      this.auditRepo.count({ where: { action: In(SECURITY_ACTIONS) } }),
      this.auditRepo.count({ where: { action: In(USER_ACTIONS) } }),
    ]);

    return {
      items: items.map((row) => ({
        id: row.id,
        adminId: row.adminId,
        adminEmail: row.adminEmail,
        adminName: row.adminName,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        targetLabel: row.targetLabel,
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
        metadata: row.metadata,
        createdAt: row.createdAt,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      summary: {
        total: totalAll,
        last24h,
        securityEvents,
        userActions,
      },
    };
  }
}
