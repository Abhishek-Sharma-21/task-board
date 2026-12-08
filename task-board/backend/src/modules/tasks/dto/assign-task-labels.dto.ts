import { IsArray, IsUUID } from 'class-validator';

export class AssignTaskLabelsDto {
  @IsArray()
  @IsUUID(undefined, { each: true })
  labelIds: string[];
}
