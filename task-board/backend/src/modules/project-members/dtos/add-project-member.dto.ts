import { IsEmail, IsOptional, IsUUID } from 'class-validator';

export class AddProjectMemberDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;
}
