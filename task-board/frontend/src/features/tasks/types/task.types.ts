export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface TaskAssignee {
  id: string;
  name: string;
  email: string;
}

export interface TaskLabel {
  id: string;
  name: string;
  color: string;
}

export interface TaskDependency {
  id: string;
  dependsOnTaskId: string;
  type: DependencyType;
}

export interface Task {
  id: string;
  projectId: string;
  boardId: string;
  boardColumnId: string;
  parentTaskId: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  startDate: string | null;
  dueDate: string | null;
  position: number;
  estimateMinutes: number | null;
  completedAt: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  assignees: TaskAssignee[];
  labels: TaskLabel[];
  dependencies: TaskDependency[];
  subtasks: Array<{
    id: string;
    title: string;
    priority: TaskPriority;
    boardColumnId: string;
    position: number;
  }>;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  boardColumnId: string;
  priority?: TaskPriority;
  startDate?: string;
  dueDate?: string;
  parentTaskId?: string;
  estimateMinutes?: number;
  assigneeIds?: string[];
  labelIds?: string[];
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  boardColumnId?: string;
  priority?: TaskPriority;
  startDate?: string | null;
  dueDate?: string | null;
  parentTaskId?: string | null;
  estimateMinutes?: number | null;
}

export interface MyTaskItem extends Task {
  organizationId: string;
  organizationName: string;
  workspaceType?: 'PERSONAL' | 'ORGANIZATION';
  projectName: string;
  boardName: string;
  columnName: string;
  columnType: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CUSTOM';
}

export interface TaskPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface TaskScopeFilter {
  organizationId?: string;
  workspaceType?: 'PERSONAL' | 'ORGANIZATION';
  page?: number;
  limit?: number;
  search?: string;
  priority?: TaskPriority;
  status?: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CUSTOM';
  scheduled?: 'scheduled' | 'unscheduled';
}

export interface PaginatedMyTasksResponse {
  data: MyTaskItem[];
  pagination: TaskPaginationMeta;
}

export interface MySpaceQuery {
  tab?: 'ALL' | 'PRIVATE' | 'ASSIGNED';
  page?: number;
  limit?: number;
  projectPage?: number;
  projectLimit?: number;
}

export interface DashboardQuery {
  organizationId?: string;
  workspaceType?: 'PERSONAL' | 'ORGANIZATION';
  orgPage?: number;
  orgLimit?: number;
  projectPage?: number;
  projectLimit?: number;
  boardPage?: number;
  boardLimit?: number;
  taskPage?: number;
  taskLimit?: number;
  search?: string;
  stageFilter?: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CUSTOM';
  priority?: TaskPriority;
  assignedToMeOnly?: boolean;
  overdueOnly?: boolean;
}

export interface DashboardTaskStats {
  total: number;
  completed: number;
  overdue: number;
  dueSoon: number;
  assignedToMe?: number;
  orgTotal: number;
  orgCompleted: number;
  personalTotal: number;
  personalCompleted: number;
}

export interface MySpaceProjectItem {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  status: 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Cancelled';
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  startDate: string | null;
  dueDate: string | null;
  archivedAt: string | null;
}

export interface MySpaceStats {
  personalProjectsCount: number;
  totalPersonalTasks: number;
  totalAssignedOrgTasks: number;
  completedCount: number;
  pendingCount: number;
  overdueCount: number;
  dueSoonCount: number;
}

export interface MySpaceResponse {
  personalWorkspace: {
    id: string;
    name: string;
    description: string | null;
    workspaceType: 'PERSONAL';
  } | null;
  personalProjects: MySpaceProjectItem[];
  personalProjectsPagination?: TaskPaginationMeta;
  personalTasks: MyTaskItem[];
  assignedOrgTasks: MyTaskItem[];
  workQueueTasks?: MyTaskItem[];
  workQueuePagination?: TaskPaginationMeta;
  sharedWithMeCount: number;
  stats: MySpaceStats;
}

export interface DashboardOrganizationItem {
  id: string;
  name: string;
  description: string | null;
  workspaceType?: 'PERSONAL' | 'ORGANIZATION';
  role: 'Owner' | 'Admin' | 'Member';
  joinedAt: string;
  projectCount: number;
  boardCount: number;
  taskCount: number;
}

export interface DashboardProjectItem {
  id: string;
  organizationId: string;
  organizationName: string;
  workspaceType?: 'PERSONAL' | 'ORGANIZATION';
  name: string;
  description: string | null;
  status: 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Cancelled';
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  startDate: string | null;
  dueDate: string | null;
  archivedAt: string | null;
  boardCount: number;
  taskCount: number;
}

export interface DashboardBoardItem {
  id: string;
  projectId: string;
  projectName: string;
  organizationId: string;
  organizationName: string;
  workspaceType?: 'PERSONAL' | 'ORGANIZATION';
  name: string;
  description: string | null;
  isDefault: boolean;
  position: number;
  columnCount: number;
  taskCount: number;
  doneCount: number;
}

export interface DashboardOverviewResponse {
  organizations: DashboardOrganizationItem[];
  projects: DashboardProjectItem[];
  boards: DashboardBoardItem[];
  tasks: MyTaskItem[];
  organizationsPagination?: TaskPaginationMeta;
  projectsPagination?: TaskPaginationMeta;
  boardsPagination?: TaskPaginationMeta;
  tasksPagination?: TaskPaginationMeta;
  taskStats?: DashboardTaskStats;
}

export interface MoveTaskInput {
  boardColumnId: string;
  position?: number;
}

export interface AssignTaskInput {
  assignees: Array<{ userId: string }>;
}

export interface CreateTaskLabelInput {
  name: string;
  color?: string;
}

export interface AssignTaskLabelsInput {
  labelIds: string[];
}

export interface AddTaskDependencyInput {
  dependsOnTaskId: string;
}
