import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';

import { AiStaticPromptType } from '../entities/ai-message.entity.js';

export class RecordStaticPromptDto {
  @IsOptional()
  @IsUUID()
  threadId?: string;

  @IsEnum(AiStaticPromptType)
  promptType: AiStaticPromptType;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  items?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsObject()
  summary?: Record<string, number>;

  @IsOptional()
  @IsInt()
  @Min(0)
  total?: number;
}
