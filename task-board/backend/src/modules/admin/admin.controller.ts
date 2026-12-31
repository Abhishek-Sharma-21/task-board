import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AdminJwtGuard } from './guards/admin-jwt.guard.js';
import { AdminEmailVerifiedGuard } from './guards/admin-email-verified.guard.js';
import { AdminService } from './admin.service.js';
import {
  AdminAuditService,
  extractRequestAuditMeta,
} from './admin-audit.service.js';
import { AdminSettingsService } from './admin-settings.service.js';
import { AdminAuditAction } from './entities/admin-audit-log.entity.js';
import { AdminAuditLogsQueryDto } from './dto/admin-audit-query.dto.js';
import {
  AdminOrganizationsQueryDto,
  AdminPaginationQueryDto,
  AdminProjectsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin-query.dto.js';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto.js';
import { UpdateAdminSettingsDto } from './dto/update-admin-settings.dto.js';

type AdminRequest = Request & {
  admin?: { sub: string; email: string; name: string; role: string };
};

@Controller('admin')
@UseGuards(AdminJwtGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly auditService: AdminAuditService,
    private readonly settingsService: AdminSettingsService,
  ) {}

  @Get('overview')
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('settings')
  @UseGuards(AdminEmailVerifiedGuard)
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Patch('settings')
  @UseGuards(AdminEmailVerifiedGuard)
  async updateSettings(
    @Req() request: AdminRequest,
    @Body() dto: UpdateAdminSettingsDto,
  ) {
    if (!request.admin) {
      throw new UnauthorizedException();
    }

    const result = await this.settingsService.updateAuditRetention(
      dto.auditLogRetentionDays,
      request.admin.sub,
    );

    void this.auditService.log({
      adminId: request.admin.sub,
      adminEmail: request.admin.email,
      adminName: request.admin.name,
      action: AdminAuditAction.ADMIN_SETTINGS_UPDATED,
      targetType: 'SYSTEM',
      targetLabel: 'Audit log retention policy',
      metadata: {
        previousDays: result.previousDays,
        newDays: result.auditLogRetentionDays,
      },
      ...extractRequestAuditMeta(request),
    });

    return result;
  }

  @Post('audit-logs/purge')
  @UseGuards(AdminEmailVerifiedGuard)
  async purgeAuditLogs(@Req() request: AdminRequest) {
    if (!request.admin) {
      throw new UnauthorizedException();
    }

    const result = await this.settingsService.purgeExpiredAuditLogs();

    void this.auditService.log({
      adminId: request.admin.sub,
      adminEmail: request.admin.email,
      adminName: request.admin.name,
      action: AdminAuditAction.ADMIN_AUDIT_LOGS_PURGED,
      targetType: 'SYSTEM',
      targetLabel: 'Expired audit logs',
      metadata: result,
      ...extractRequestAuditMeta(request),
    });

    return {
      message:
        result.retentionDays === 0
          ? 'Auto-deletion is disabled; no logs were removed.'
          : result.deletedCount === 0
            ? `No logs older than ${result.retentionDays} days were found.`
            : `Deleted ${result.deletedCount} log(s) older than ${result.retentionDays} days.`,
      ...result,
    };
  }

  @Get('audit-logs')
  @UseGuards(AdminEmailVerifiedGuard)
  listAuditLogs(@Query() query: AdminAuditLogsQueryDto) {
    return this.auditService.listLogs(query);
  }

  @Get('users')
  @UseGuards(AdminEmailVerifiedGuard)
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @UseGuards(AdminEmailVerifiedGuard)
  getUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserById(id);
  }

  @Patch('users/:id')
  @UseGuards(AdminEmailVerifiedGuard)
  async updateUser(
    @Req() request: AdminRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdminUserDto,
  ) {
    const result = await this.adminService.updateUser(id, dto);

    if (request.admin) {
      void this.auditService.log({
        adminId: request.admin.sub,
        adminEmail: request.admin.email,
        adminName: request.admin.name,
        action: dto.isActive
          ? AdminAuditAction.USER_REACTIVATED
          : AdminAuditAction.USER_DEACTIVATED,
        targetType: 'USER',
        targetId: result.user.id,
        targetLabel: `${result.user.name} (${result.user.email})`,
        metadata: { isActive: dto.isActive },
        ...extractRequestAuditMeta(request),
      });
    }

    return result;
  }

  @Delete('users/:id')
  @UseGuards(AdminEmailVerifiedGuard)
  async deleteUser(
    @Req() request: AdminRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const result = await this.adminService.deleteUser(id);

    if (request.admin) {
      void this.auditService.log({
        adminId: request.admin.sub,
        adminEmail: request.admin.email,
        adminName: request.admin.name,
        action: AdminAuditAction.USER_DELETED,
        targetType: 'USER',
        targetId: result.deletedUser.id,
        targetLabel: `${result.deletedUser.name} (${result.deletedUser.email})`,
        ...extractRequestAuditMeta(request),
      });
    }

    return { message: result.message };
  }

  @Get('organizations')
  @UseGuards(AdminEmailVerifiedGuard)
  listOrganizations(@Query() query: AdminOrganizationsQueryDto) {
    return this.adminService.listOrganizations(query);
  }

  @Get('organizations/:id')
  @UseGuards(AdminEmailVerifiedGuard)
  getOrganization(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getOrganizationById(id);
  }

  @Get('projects')
  @UseGuards(AdminEmailVerifiedGuard)
  listProjects(@Query() query: AdminProjectsQueryDto) {
    return this.adminService.listProjects(query);
  }

  @Get('ai/overview')
  @UseGuards(AdminEmailVerifiedGuard)
  getAiOverview() {
    return this.adminService.getAiOverview();
  }

  @Get('ai/conversations')
  @UseGuards(AdminEmailVerifiedGuard)
  listAiConversations(@Query() query: AdminPaginationQueryDto) {
    return this.adminService.listAiConversations(query);
  }

  @Get('ai/conversations/:id')
  @UseGuards(AdminEmailVerifiedGuard)
  getAiConversation(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getAiConversationById(id);
  }
}
