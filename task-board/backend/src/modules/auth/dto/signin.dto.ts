import { Transform } from 'class-transformer';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { stripInvisibleChars } from './signup.dto.js';

export class SignInDto {
  @IsEmail()
  email: string;

  @Transform(({ value }) => stripInvisibleChars(value))
  @IsString()
  @MinLength(8)
  password: string;
}
