export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Cancelled';
export type ProjectPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

import type { WorkspaceType, OrganizationDetails } from '../../organizations/types/organization.types';
import type { BoardWithColumns } from '../../boards/types/board.types';
import type { Task, TaskLabel } from '../../tasks/types/task.types';

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: string | null;
  dueDate: string | null;
  createdById: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  workspaceType?: WorkspaceType;
}

export interface ProjectPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ProjectsListResponse {
  data: Project[];
  pagination: ProjectPagination;
}

export interface SharedProjectItem {
  id: string;
  organizationId: string;
  workspaceName: string;
  workspaceType: 'PERSONAL' | 'ORGANIZATION';
  ownerId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: string | null;
  dueDate: string | null;
  archivedAt: string | null;
  role: ProjectMemberRole;
  canRead: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  joinedAt: string;
}

export interface SharedProjectsResponse {
  data: SharedProjectItem[];
  pagination?: ProjectPagination;
}

export interface ProjectQuery {
  search?: string;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  page?: number;
  limit?: number;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  coverImageUrl?: string;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  startDate?: string;
  dueDate?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  coverImageUrl?: string | null;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  startDate?: string | null;
  dueDate?: string | null;
  archived?: boolean;
}

export interface DeleteProjectResponse {
  message: string;
}

export type ProjectMemberRole = 'Manager' | 'Admin' | 'Member' | 'Viewer';

export interface ProjectMemberUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface ProjectPermissions {
  canRead: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectMemberRole;
  canRead: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  joinedAt: string;
  user: ProjectMemberUser;
}

export interface ProjectMemberPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ProjectMembersListResponse {
  data: ProjectMember[];
  pagination: ProjectMemberPagination;
}

export interface ProjectMemberQuery {
  search?: string;
  role?: ProjectMemberRole;
  page?: number;
  limit?: number;
}

export interface PersonalCollaborator {
  id: string;
  name: string;
  email: string;
}

export interface PersonalCollaboratorsResponse {
  data: PersonalCollaborator[];
}

export interface AddProjectMemberInput {
  userId?: string;
  email?: string;
}

export interface UpdateProjectMemberRoleInput {
  role: ProjectMemberRole;
}

export type UpdateProjectMemberPermissionsInput = ProjectPermissions;

export interface ProjectInvitation {
  id: string;
  email: string;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled' | 'Expired';
  permissions: ProjectPermissions;
  expiresAt: string;
  createdAt: string;
  respondedAt: string | null;
  invitedBy: { id: string; name: string } | null;
  project?: { id: string; name: string; organizationId: string };
}

export interface ProjectInvitationsResponse {
  total?: number;
  invitations: ProjectInvitation[];
}

export interface DeleteProjectMemberResponse {
  message: string;
}

export interface ProjectBoardWorkspaceResponse {
  project: Project;
  organization: OrganizationDetails | null;
  boards: BoardWithColumns[];
  selectedBoardId: string | null;
  tasks: Task[];
  labels: TaskLabel[];
  members: ProjectMember[];
}

export interface ProjectFileRecord {
  id: string;
  projectId: string;
  messageId: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: {
    id: string;
    name: string;
    email: string;
  };
}

export interface ProjectFilesListResponse {
  data: ProjectFileRecord[];
  pagination: ProjectPagination;
}

export interface ProjectChatMessage {
  id: string;
  projectId: string;
  body: string;
  createdAt: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  sender: {
    id: string;
    name: string;
    email: string;
  };
  attachments: ProjectFileRecord[];
}

export interface ProjectChatDeleteResponse {
  id: string;
  projectId: string;
  hardDeleted: boolean;
  deletedAt: string | null;
  message: ProjectChatMessage | null;
}

export interface ProjectChatMessagesResponse {
  data: ProjectChatMessage[];
  pagination: ProjectPagination;
}

export interface ProjectChatRealtimeTokenResponse {
  configured: boolean;
  clientId: string;
  channelName?: string;
  tokenRequest?: unknown;
}
