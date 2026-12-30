import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt.guard.js';
import { AblyService } from './ably.service.js';
import {
  CreateOrganizationAnnouncementDto,
  PauseNotificationsDto,
  UpdateOrganizationNotificationSettingsDto,
  UpdatePersonalNotificationPreferencesDto,
} from './dto/notification-settings.dto.js';
import { NotificationsService } from './notifications.service.js';
import { RegisterPushTokenDto } from './dto/register-push-token.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

@Controller()
@UseGuards(JwtGuard)
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly ablyService: AblyService,
  ) {}

  @Post('notifications/ably-token')
  createAblyToken(@Req() req: AuthenticatedRequest) {
    return this.ablyService.createTokenRequest(req.user.sub);
  }

  @Get('notifications')
  listNotifications(
    @Req() req: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.listNotifications(
      req.user.sub,
      page ? Number(page) : 1,
      limit ? Number(limit) : 25,
    );
  }

  @Patch('notifications/read-all')
  markAllAsRead(@Req() req: AuthenticatedRequest) {
    return this.notificationsService.markAllAsRead(req.user.sub);
  }

  @Delete('notifications')
  clearAll(@Req() req: AuthenticatedRequest) {
    return this.notificationsService.clearAll(req.user.sub);
  }

  @Patch('notifications/:id/read')
  markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.notificationsService.markAsRead(req.user.sub, id);
  }

  @Get('notifications/preferences')
  getPersonalPreferences(
    @Req() req: AuthenticatedRequest,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.notificationsService.getPersonalPreferences(
      req.user.sub,
      organizationId,
    );
  }

  @Put('notifications/preferences')
  updatePersonalPreferences(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdatePersonalNotificationPreferencesDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.notificationsService.updatePersonalPreferences(
      req.user.sub,
      dto,
      organizationId,
    );
  }

  @Post('notifications/preferences/pause')
  pauseNotifications(
    @Req() req: AuthenticatedRequest,
    @Body() dto: PauseNotificationsDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.notificationsService.pauseNotifications(
      req.user.sub,
      dto,
      organizationId,
    );
  }

  @Get('organizations/:organizationId/notification-settings')
  getOrganizationSettings(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.notificationsService.getOrganizationSettings(
      organizationId,
      req.user.sub,
    );
  }

  @Put('organizations/:organizationId/notification-settings')
  updateOrganizationSettings(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @Body() dto: UpdateOrganizationNotificationSettingsDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.notificationsService.updateOrganizationSettings(
      organizationId,
      req.user.sub,
      dto,
    );
  }

  @Post('organizations/:organizationId/announcements')
  sendAnnouncement(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @Body() dto: CreateOrganizationAnnouncementDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.notificationsService.sendOrganizationAnnouncement(
      organizationId,
      req.user.sub,
      dto,
    );
  }

  @Post('notifications/push-token')
  async registerPushToken(
    @Req() req: AuthenticatedRequest,
    @Body() dto: RegisterPushTokenDto,
  ) {
    return this.notificationsService.registerPushToken(req.user.sub, dto.token, dto.platform);
  }
}
