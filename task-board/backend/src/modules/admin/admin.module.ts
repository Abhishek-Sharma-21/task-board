import { Module } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { appConfig } from '../../config/app.config.js';
import { EmailModule } from '../../email/email.module.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { RefreshToken } from '../auth/entities/refresh-token.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { Task } from '../tasks/entities/task.entity.js';
import { AiConversation } from '../ai/entities/ai-conversation.entity.js';
import { AiMessage } from '../ai/entities/ai-message.entity.js';
import { AdminEntity } from './entities/admin.entity.js';
import { AdminRefreshToken } from './entities/admin-refresh-token.entity.js';
import { AdminAuditLog } from './entities/admin-audit-log.entity.js';
import { AdminSetting } from './entities/admin-setting.entity.js';
import { ADMIN_JWT_SERVICE } from './admin.constants.js';
import { AdminJwtGuard } from './guards/admin-jwt.guard.js';
import { AdminEmailVerifiedGuard } from './guards/admin-email-verified.guard.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AdminSettingsService } from './admin-settings.service.js';
import { AdminAuthService } from './admin-auth.service.js';
import { AdminAuthController } from './admin-auth.controller.js';
import { AdminService } from './admin.service.js';
import { AdminController } from './admin.controller.js';

@Module({
  imports: [
    EmailModule,
    TypeOrmModule.forFeature([
      AdminEntity,
      AdminRefreshToken,
      AdminAuditLog,
      AdminSetting,
      UserEntity,
      RefreshToken,
      Organization,
      OrganizationMember,
      Project,
      ProjectMember,
      Task,
      AiConversation,
      AiMessage,
    ]),
  ],
  controllers: [AdminAuthController, AdminController],
  providers: [
    {
      provide: ADMIN_JWT_SERVICE,
      useFactory: () =>
        new JwtService({
          secret: appConfig.adminJwtAccessSecret,
          signOptions: {
            expiresIn: appConfig.adminJwtAccessExpiresIn as any,
          },
        }),
    },
    AdminJwtGuard,
    AdminEmailVerifiedGuard,
    AdminAuditService,
    AdminSettingsService,
    AdminAuthService,
    AdminService,
  ],
  exports: [AdminAuthService, AdminService, AdminAuditService, AdminSettingsService],
})
export class AdminModule {}
