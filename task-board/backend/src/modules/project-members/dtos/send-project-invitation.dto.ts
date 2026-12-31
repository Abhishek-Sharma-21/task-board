import { IsEmail, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ProjectPermissionsDto } from './project-permissions.dto.js';

export class SendProjectInvitationDto {
  @IsEmail()
  email: string;

  @ValidateNested()
  @Type(() => ProjectPermissionsDto)
  permissions: ProjectPermissionsDto;
}
