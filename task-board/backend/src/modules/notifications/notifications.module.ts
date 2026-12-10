import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailModule } from '../../email/email.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { AblyService } from './ably.service.js';
import { NotificationEntity } from './entities/notification.entity.js';
import { OrganizationNotificationSettingsEntity } from './entities/organization-notification-settings.entity.js';
import { UserNotificationPreferencesEntity } from './entities/user-notification-preferences.entity.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

@Global()
@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      NotificationEntity,
      OrganizationNotificationSettingsEntity,
      UserNotificationPreferencesEntity,
      OrganizationMember,
      Organization,
      UserEntity,
    ]),
    AuthModule,
    EmailModule,
  ],
  controllers: [NotificationsController],
  providers: [AblyService, NotificationsService],
  exports: [AblyService, NotificationsService],
})
export class NotificationsModule {}
