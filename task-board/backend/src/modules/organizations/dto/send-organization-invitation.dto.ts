import { IsEmail } from 'class-validator';

export class SendOrganizationInvitationDto {
  @IsEmail()
  email: string;
}
