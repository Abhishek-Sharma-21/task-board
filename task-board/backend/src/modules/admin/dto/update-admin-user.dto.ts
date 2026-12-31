import { IsBoolean } from 'class-validator';

/** Admin can only deactivate or reactivate a user account — display name and
 *  email verification status cannot be modified by an admin. */
export class UpdateAdminUserDto {
  @IsBoolean()
  isActive: boolean;
}
