import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

export class VerifyResetOtpDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  otp: string;
}
