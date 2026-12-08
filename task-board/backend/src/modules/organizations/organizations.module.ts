import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationsController } from './organizations.controller.js';
import { OrganizationsService } from './organizations.service.js';
import { Organization } from './entities/organization.entity.js';
import { OrganizationMember } from './entities/organization-member.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { OrganizationInvitation } from './entities/organization-invitation.entity.js';
import { EmailModule } from '../../email/email.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Organization,
      OrganizationMember,
      UserEntity,
      OrganizationInvitation,
    ]),
    AuthModule,
    EmailModule,
  ],
  controllers: [OrganizationsController],
  providers: [OrganizationsService],
  exports: [OrganizationsService, TypeOrmModule],
})
export class OrganizationsModule {}
