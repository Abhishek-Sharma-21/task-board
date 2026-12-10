export type WorkspaceType = 'PERSONAL' | 'ORGANIZATION';

export type OrganizationRole = 'Owner' | 'Admin' | 'Member';

export interface Organization {
  id: string;
  name: string;
  description: string | null;
  workspaceType?: WorkspaceType;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationDetails extends Organization {
  role: OrganizationRole;
}

export interface OrganizationsListMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface GetOrganizationsQuery {
  page?: number;
  limit?: number;
  sortBy?: 'name' | 'createdAt' | 'updatedAt';
  sortOrder?: 'ASC' | 'DESC';
  search?: string;
}

export interface CreateOrganizationInput {
  name: string;
  description?: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  description?: string;
}

export interface DeleteOrganizationResponse {
  message: string;
}

export type InvitationStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled' | 'Expired';

export interface SendOrganizationInvitationInput {
  email: string;
}

export interface SendOrganizationInvitationResponse {
  message: string;
  emailSent: boolean;
  invitation: {
    id: string;
    email: string;
    status: InvitationStatus;
    expiresAt: string;
  };
}

export interface ReceivedOrganizationInvitation {
  id: string;
  email: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  organization: {
    id: string;
    name: string;
  };
  invitedBy: {
    id: string;
  };
}

export interface ReceivedInvitationsResponse {
  total: number;
  invitations: ReceivedOrganizationInvitation[];
}

export interface SentOrganizationInvitation {
  id: string;
  email: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  respondedAt: string | null;
  invitedBy: {
    id: string;
    name: string;
  };
}

export interface SentInvitationsResponse {
  total: number;
  invitations: SentOrganizationInvitation[];
}

export interface AcceptInvitationResponse {
  message: string;
  organizationId: string;
  memberId: string;
  role: OrganizationRole;
}

export interface MessageResponse {
  message: string;
}
