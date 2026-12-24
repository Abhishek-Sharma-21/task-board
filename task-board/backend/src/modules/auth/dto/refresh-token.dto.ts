import { IsOptional, IsString, Length, Matches } from 'class-validator';

export class RefreshDto {
  @IsOptional()
  @IsString()
  @Length(128, 128)
  @Matches(/^[a-f0-9]{128}$/i)
  refreshToken: string;
}
