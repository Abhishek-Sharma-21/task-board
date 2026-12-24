import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

/** Strip zero-width/BOM characters (U+200B-U+200D, U+FEFF) that pasting or
 *  mobile keyboards can inject into passwords, so length validation sees
 *  what the user actually typed. */
export const stripInvisibleChars = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if ((code >= 0x200b && code <= 0x200d) || code === 0xfeff) continue;
    out += ch;
  }
  return out;
};

export class SignUpDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(({ value }) => stripInvisibleChars(value))
  @IsString()
  @MinLength(8)
  @MaxLength(256)
  password: string;
}
