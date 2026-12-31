import { IsString, MinLength, ValidateIf } from 'class-validator';

export class RespondProjectInvitationDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MinLength(32)
  token?: string;
}
