import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { stripInvisibleChars } from '../../auth/dto/signup.dto.js';

export class AdminLoginDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(({ value }) => stripInvisibleChars(value))
  @IsString()
  @MinLength(8)
  @MaxLength(256)
  password: string;
}
