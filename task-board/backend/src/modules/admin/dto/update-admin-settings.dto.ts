import { IsIn, IsInt } from 'class-validator';

export const ALLOWED_AUDIT_RETENTION_DAYS = [
  0, 7, 15, 30, 60, 90, 180, 365,
] as const;

export type AuditRetentionDays = (typeof ALLOWED_AUDIT_RETENTION_DAYS)[number];

export class UpdateAdminSettingsDto {
  @IsInt()
  @IsIn(ALLOWED_AUDIT_RETENTION_DAYS)
  auditLogRetentionDays: AuditRetentionDays;
}
