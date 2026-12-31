import { IsEnum, IsOptional } from 'class-validator';
import { AdminPaginationQueryDto } from './admin-query.dto.js';
import { AdminAuditAction } from '../entities/admin-audit-log.entity.js';

export class AdminAuditLogsQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsEnum(AdminAuditAction)
  action?: AdminAuditAction;
}
