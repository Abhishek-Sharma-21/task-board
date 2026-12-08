import { IsEnum } from 'class-validator';
import { OrganizationRole } from '../entities/organization-member.entity.js';

export class UpdateOrganizationMemberRoleDto {
  @IsEnum([OrganizationRole.ADMIN, OrganizationRole.MEMBER])
  role: OrganizationRole.ADMIN | OrganizationRole.MEMBER;
}
