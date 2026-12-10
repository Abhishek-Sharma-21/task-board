import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { OrganizationMember } from '../organizations/entities/organization-member.entity.js';
import { appConfig } from '../../config/app.config.js';
import { JwtGuard } from './guards/jwt.guard.js';
import { EmailModule } from '../../email/email.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity, RefreshToken, Organization, OrganizationMember]),
    JwtModule.register({
      secret: appConfig.jwtAccessSecret,
      signOptions: { expiresIn: appConfig.jwtAccessExpiresIn as any },
    }),
    EmailModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtGuard],
  exports: [AuthService, JwtModule, JwtGuard],
})
export class AuthModule {}
