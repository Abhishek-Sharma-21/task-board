import { IsEnum } from 'class-validator';
import { ProjectRole } from '../../projects/entities/project-member.entity.js';

export class UpdateProjectMemberRoleDto {
  @IsEnum(ProjectRole)
  role: ProjectRole;
}
