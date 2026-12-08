import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { OrganizationRole } from '../entities/organization-member.entity.js';

export class GetOrganizationMembersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @IsOptional()
  @IsIn(['joinedAt'])
  sortBy: 'joinedAt' = 'joinedAt';

  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sortOrder: 'ASC' | 'DESC' = 'ASC';

  @IsOptional()
  @IsIn(Object.values(OrganizationRole))
  role?: OrganizationRole;

  @IsOptional()
  @IsString()
  search?: string;
}
