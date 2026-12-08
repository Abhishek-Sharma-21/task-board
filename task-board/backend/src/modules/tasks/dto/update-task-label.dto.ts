import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateTaskLabelDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  color?: string;
}
