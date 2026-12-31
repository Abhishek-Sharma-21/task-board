import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { AdminSetting } from './entities/admin-setting.entity.js';
import { AdminAuditLog } from './entities/admin-audit-log.entity.js';
import {
  ALLOWED_AUDIT_RETENTION_DAYS,
  type AuditRetentionDays,
} from './dto/update-admin-settings.dto.js';

const AUDIT_RETENTION_KEY = 'audit_log_retention';
const DEFAULT_RETENTION_DAYS: AuditRetentionDays = 90;

@Injectable()
export class AdminSettingsService {
  private readonly logger = new Logger(AdminSettingsService.name);

  constructor(
    @InjectRepository(AdminSetting)
    private readonly settingRepo: Repository<AdminSetting>,
    @InjectRepository(AdminAuditLog)
    private readonly auditRepo: Repository<AdminAuditLog>,
  ) {}

  private normalizeRetention(raw: unknown): AuditRetentionDays {
    const num = Number(raw);
    if ((ALLOWED_AUDIT_RETENTION_DAYS as readonly number[]).includes(num)) {
      return num as AuditRetentionDays;
    }
    return DEFAULT_RETENTION_DAYS;
  }

  private async countExpiredLogs(retentionDays: AuditRetentionDays): Promise<number> {
    if (retentionDays <= 0) return 0;
    const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
    return this.auditRepo.count({ where: { createdAt: LessThan(cutoff) } });
  }

  async getSettings() {
    const row = await this.settingRepo.findOne({
      where: { key: AUDIT_RETENTION_KEY },
    });
    const auditLogRetentionDays = row
      ? this.normalizeRetention(row.value?.days)
      : DEFAULT_RETENTION_DAYS;

    const expiredLogsCount = await this.countExpiredLogs(auditLogRetentionDays);

    return {
      auditLogRetentionDays,
      allowedRetentionDays: ALLOWED_AUDIT_RETENTION_DAYS,
      expiredLogsCount,
      updatedAt: row?.updatedAt ?? null,
    };
  }

  async updateAuditRetention(
    days: AuditRetentionDays,
    updatedByAdminId: string,
  ) {
    const existing = await this.settingRepo.findOne({
      where: { key: AUDIT_RETENTION_KEY },
    });
    const previousDays = existing
      ? this.normalizeRetention(existing.value?.days)
      : DEFAULT_RETENTION_DAYS;

    const saved = await this.settingRepo.save(
      this.settingRepo.create({
        key: AUDIT_RETENTION_KEY,
        value: { days },
        updatedByAdminId,
      }),
    );

    const expiredLogsCount = await this.countExpiredLogs(days);

    return {
      message:
        days === 0
          ? 'Audit logs will be kept forever.'
          : `Audit logs older than ${days} days will be deleted automatically.`,
      auditLogRetentionDays: days,
      previousDays,
      expiredLogsCount,
      updatedAt: saved.updatedAt,
    };
  }

  async purgeExpiredAuditLogs(): Promise<{
    retentionDays: AuditRetentionDays;
    deletedCount: number;
  }> {
    const { auditLogRetentionDays } = await this.getSettings();
    if (auditLogRetentionDays <= 0) {
      return { retentionDays: 0, deletedCount: 0 };
    }

    const cutoff = new Date(Date.now() - auditLogRetentionDays * 86_400_000);
    const result = await this.auditRepo.delete({ createdAt: LessThan(cutoff) });
    const deletedCount = result.affected ?? 0;

    if (deletedCount > 0) {
      this.logger.log(
        `Purged ${deletedCount} admin audit log(s) older than ${auditLogRetentionDays} day(s).`,
      );
    }

    return { retentionDays: auditLogRetentionDays, deletedCount };
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async handleScheduledAuditCleanup() {
    try {
      await this.purgeExpiredAuditLogs();
    } catch (error) {
      this.logger.error(
        'Scheduled admin audit log cleanup failed',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
