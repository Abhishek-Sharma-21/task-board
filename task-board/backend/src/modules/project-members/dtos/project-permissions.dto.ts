import { IsBoolean } from 'class-validator';

export class ProjectPermissionsDto {
  @IsBoolean()
  canRead: boolean;

  @IsBoolean()
  canCreate: boolean;

  @IsBoolean()
  canEdit: boolean;

  @IsBoolean()
  canDelete: boolean;
}
