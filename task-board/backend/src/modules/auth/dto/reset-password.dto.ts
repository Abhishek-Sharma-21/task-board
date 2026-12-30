import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { stripInvisibleChars } from './signup.dto.js';

export class ResetPasswordDto {
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  resetToken: string;

  @Transform(({ value }) => stripInvisibleChars(value))
  @IsString()
  @MinLength(8)
  @MaxLength(256)
  newPassword: string;
}
