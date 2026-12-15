import { IsString, MaxLength, MinLength } from 'class-validator';

export class EditProjectMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body: string;
}
