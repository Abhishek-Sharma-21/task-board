import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class MoveTaskDto {
  @IsUUID()
  boardColumnId: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  position?: number;
}
