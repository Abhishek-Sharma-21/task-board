import type { Organization, OrganizationRole } from './organization.types';

export interface OrganizationMember {
  id: string;
  role: OrganizationRole;
  joinedAt: string;
  organization: Organization;
}

export interface OrganizationsListResponse {
  data: OrganizationMember[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface WorkspacesResponse {
  personal: Organization;
  organizations: OrganizationMember[];
}

export interface OrganizationMemberRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: OrganizationRole;
  joinedAt: string;
}

export interface OrganizationMembersListResponse {
  data: OrganizationMemberRecord[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface GetOrganizationMembersQuery {
  page?: number;
  limit?: number;
  sortBy?: 'joinedAt';
  sortOrder?: 'ASC' | 'DESC';
  role?: OrganizationRole;
  search?: string;
}

export interface UpdateOrganizationMemberRoleInput {
  role: 'Admin' | 'Member';
}

export interface UpdateOrganizationMemberRoleResponse {
  message: string;
  data: {
    id: string;
    userId: string;
    role: OrganizationRole;
  };
}

export interface RemoveOrganizationMemberResponse {
  message: string;
}

export interface LeaveOrganizationResponse {
  message: string;
}

export interface TransferOrganizationOwnershipInput {
  memberId: string;
}

export interface TransferOrganizationOwnershipResponse {
  message: string;
  data: {
    previousOwnerId: string;
    newOwnerId: string;
  };
}
