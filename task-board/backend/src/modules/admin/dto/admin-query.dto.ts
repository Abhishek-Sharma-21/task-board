import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { WorkspaceType } from '../../organizations/entities/organization.entity.js';
import {
  ProjectPriority,
  ProjectStatus,
} from '../../projects/entities/project.entity.js';

export class AdminPaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(120)
  search?: string;
}

export enum AdminUsersVerifiedFilter {
  ALL = 'all',
  TRUE = 'true',
  FALSE = 'false',
}

export enum AdminUsersStatusFilter {
  ALL = 'all',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export enum AdminUsersSort {
  NEWEST = 'newest',
  OLDEST = 'oldest',
  NAME = 'name',
}

export class AdminUsersQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsEnum(AdminUsersVerifiedFilter)
  verified?: AdminUsersVerifiedFilter = AdminUsersVerifiedFilter.ALL;

  @IsOptional()
  @IsEnum(AdminUsersStatusFilter)
  status?: AdminUsersStatusFilter = AdminUsersStatusFilter.ALL;

  @IsOptional()
  @IsEnum(AdminUsersSort)
  sort?: AdminUsersSort = AdminUsersSort.NEWEST;
}

export class AdminOrganizationsQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsEnum(WorkspaceType)
  workspaceType?: WorkspaceType;
}

export class AdminProjectsQueryDto extends AdminPaginationQueryDto {
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @IsOptional()
  @IsEnum(ProjectPriority)
  priority?: ProjectPriority;

  @IsOptional()
  @IsUUID()
  organizationId?: string;
}
