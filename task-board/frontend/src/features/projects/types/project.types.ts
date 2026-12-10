export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Cancelled';
export type ProjectPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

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
  joinedAt: string;
}

export interface SharedProjectsResponse {
  data: SharedProjectItem[];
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

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectMemberRole;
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

export interface DeleteProjectMemberResponse {
  message: string;
}
