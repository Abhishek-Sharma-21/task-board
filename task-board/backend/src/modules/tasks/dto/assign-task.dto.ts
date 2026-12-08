import { IsArray, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class AssignUserDto {
  @IsUUID()
  userId: string;
}

export class AssignTaskDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssignUserDto)
  assignees: AssignUserDto[];
}
