import { IsArray, IsUUID, ArrayNotEmpty } from 'class-validator';

export class ReorderBoardsDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  boardIds: string[];
}
