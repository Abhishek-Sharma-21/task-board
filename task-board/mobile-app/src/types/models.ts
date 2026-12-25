export type WorkspaceType = 'PERSONAL' | 'ORGANIZATION';
export type OrganizationRole = 'Owner' | 'Admin' | 'Member';
export type ProjectRole = 'Manager' | 'Admin' | 'Member' | 'Viewer';
export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Cancelled';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type BoardColumnType = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CUSTOM';

export interface AiTaskResult {
  taskId: string;
  taskName: string;
  projectName: string | null;
  projectId?: string | null;
  boardId?: string | null;
  organizationId?: string | null;
  organizationName?: string | null;
  workspaceType?: WorkspaceType | null;
  priority: TaskPriority | null;
  status: BoardColumnType | null;
  dueDate: string | null;
}

export interface AiQueryInput {
  message: string;
  threadId?: string;
  organizationId?: string;
  projectId?: string;
}

export interface AiQueryResponse {
  threadId: string;
  aiResponse: string;
  awaitingClarification: boolean;
  result?: AiTaskResult[];
  createdProject?: {
    projectId: string;
    organizationId: string;
    name: string;
    workspaceType: WorkspaceType;
  };
}

export type AiStaticPromptType =
  | 'SHOW_MY_TASKS'
  | 'SHOW_MY_PROJECTS'
  | 'SHOW_TODAYS_TASKS'
  | 'SHOW_TASK_SUMMARY';

export interface AiStaticResponseMetadata {
  source: 'STATIC_API';
  promptType: AiStaticPromptType;
  endpoint: string;
  items?: Record<string, unknown>[];
  summary?: Record<string, number>;
  total?: number;
}

export interface AiRecordStaticPromptResponse {
  threadId: string;
  userMessage: AiMessage;
  assistantMessage: AiMessage;
}

export interface AiConversationSummary {
  threadId: string;
  title: string;
  preview: string;
  lastActiveAt: string;
  createdAt: string;
}

export interface AiMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  createdAt: string;
  result?: AiTaskResult[];
  createdProject?: {
    projectId: string;
    organizationId: string;
    name: string;
    workspaceType: 'PERSONAL' | 'ORGANIZATION';
  };
  awaitingClarification?: boolean;
  staticResponse?: AiStaticResponseMetadata;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  platformRole?: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  description: string | null;
  workspaceType: WorkspaceType;
  ownerId: string;
  role?: OrganizationRole;
}

export interface ProjectItem {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  priority: TaskPriority;
  startDate: string | null;
  dueDate: string | null;
  archivedAt: string | null;
  createdAt?: string;
}

export interface BoardColumn {
  id: string;
  boardId: string;
  name: string;
  type: BoardColumnType;
  color: string;
  position: number;
}

export interface BoardWithColumns {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  columns: BoardColumn[];
}

export interface TaskMemberSummary {
  id: string;
  name: string;
  email: string;
}

export interface TaskItem {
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
  assignees: TaskMemberSummary[];
  labels?: Array<{ id: string; name: string; color: string }>;
  organizationId?: string;
  organizationName?: string;
  workspaceType?: WorkspaceType;
  projectName?: string;
  boardName?: string;
  columnName?: string;
  columnType?: BoardColumnType;
}

export interface ProjectMemberItem {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectRole;
  joinedAt: string;
  user: TaskMemberSummary;
}

export interface OrganizationMemberItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: OrganizationRole;
  joinedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
}

export type NotificationCategory =
  | 'TASK_ASSIGNED'
  | 'TASK_STATUS_CHANGED'
  | 'MENTIONED'
  | 'TASK_COMMENTED'
  | 'DUE_DATE_APPROACHING'
  | 'PROJECT_INVITATION'
  | 'MEMBER_JOINED_PROJECT'
  | 'ORG_ANNOUNCEMENT';

export interface NotificationCategoryMeta {
  key: NotificationCategory;
  label: string;
  description: string;
  defaultInApp: boolean;
  defaultEmail: boolean;
}

/** Mirrors web's NOTIFICATION_CATEGORIES (frontend/src/features/notifications/types/notification.types.ts). */
export const NOTIFICATION_CATEGORIES: NotificationCategoryMeta[] = [
  {
    key: 'TASK_ASSIGNED',
    label: 'Task assigned to me',
    description: 'When someone assigns you to a task or subtask.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'TASK_STATUS_CHANGED',
    label: 'Task status changed',
    description: 'When a task moves across workflow columns (e.g. To Do → Review → Done).',
    defaultInApp: true,
    defaultEmail: false,
  },
  {
    key: 'MENTIONED',
    label: 'Someone mentions me',
    description: 'When a teammate tags you using @name on a task.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'TASK_COMMENTED',
    label: 'New comment on my task',
    description: 'When a teammate comments on a task you created or follow.',
    defaultInApp: true,
    defaultEmail: false,
  },
  {
    key: 'DUE_DATE_APPROACHING',
    label: 'Due date approaching',
    description: 'Reminders before an assigned task deadline.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'PROJECT_INVITATION',
    label: 'Project invitation',
    description: 'When you are invited to an organization or added to a project.',
    defaultInApp: true,
    defaultEmail: true,
  },
  {
    key: 'MEMBER_JOINED_PROJECT',
    label: 'Member joined project',
    description: 'When a new member joins a project or accepts an organization invitation.',
    defaultInApp: true,
    defaultEmail: false,
  },
  {
    key: 'ORG_ANNOUNCEMENT',
    label: 'Organization announcement',
    description: 'Important broadcasts sent by organization Owners or Admins.',
    defaultInApp: true,
    defaultEmail: true,
  },
];

export const NOTIFICATION_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type NotificationWeekday = (typeof NOTIFICATION_WEEKDAYS)[number];

export interface ChannelPreference {
  inApp: boolean;
  email: boolean;
}

export interface ResolvedCategoryPreference extends ChannelPreference {
  mandatoryInApp: boolean;
  mandatoryEmail: boolean;
  disabledByOrg: boolean;
}

export interface DndSettings {
  enabled: boolean;
  startTime: string;
  endTime: string;
  timezone: string;
  days: NotificationWeekday[];
  pausedUntil: string | null;
  disableEmail: boolean;
  activeNow: boolean;
}

/** GET /notifications/preferences response (nested — mirrors web types). */
export interface PersonalNotificationPreferences {
  userId: string;
  organizationId: string | null;
  rawPreferences: Partial<Record<NotificationCategory, Partial<ChannelPreference>>>;
  effectivePreferences: Record<NotificationCategory, ResolvedCategoryPreference>;
  dnd: DndSettings;
}

export interface UpdatePersonalPreferencesInput {
  preferences?: Partial<Record<NotificationCategory, Partial<ChannelPreference>>>;
  dndEnabled?: boolean;
  dndStartTime?: string;
  dndEndTime?: string;
  dndTimezone?: string;
  dndDays?: NotificationWeekday[];
  dndDisableEmail?: boolean;
}

export type NotificationPausePreset = '1h' | '4h' | 'tomorrow' | 'resume';

export interface OrganizationNotificationSettings {
  id: string;
  organizationId: string;
  emailNotificationsEnabled: boolean;
  inAppNotificationsEnabled: boolean;
  taskNotificationsEnabled: boolean;
  dueDateRemindersEnabled: boolean;
  dueDateReminderHoursBefore: number;
  announcementNotificationsEnabled: boolean;
  defaultPreferences: Record<NotificationCategory, ChannelPreference>;
  mandatoryRules: Record<NotificationCategory, ChannelPreference>;
  updatedAt: string;
}

export type UpdateOrganizationNotificationSettingsInput = Partial<
  Omit<OrganizationNotificationSettings, 'id' | 'organizationId' | 'updatedAt'>
>;

export interface MySpaceResponse {
  personalWorkspace: WorkspaceSummary | null;
  personalProjects: ProjectItem[];
  personalTasks: TaskItem[];
  assignedOrgTasks: TaskItem[];
  workQueueTasks?: TaskItem[];
  sharedWithMeCount: number;
  stats: {
    personalProjectsCount: number;
    totalPersonalTasks: number;
    totalAssignedOrgTasks: number;
    completedCount: number;
    pendingCount: number;
    overdueCount: number;
    dueSoonCount: number;
  };
}

export interface DashboardOverviewResponse {
  organizations: Array<{
    id: string;
    name: string;
    description: string | null;
    workspaceType?: WorkspaceType;
    role: OrganizationRole;
    projectCount: number;
    boardCount: number;
    taskCount: number;
  }>;
  projects: Array<
    ProjectItem & {
      organizationName: string;
      workspaceType?: WorkspaceType;
      boardCount: number;
      taskCount: number;
    }
  >;
  boards: Array<{
    id: string;
    projectId: string;
    projectName: string;
    organizationId: string;
    organizationName: string;
    name: string;
    isDefault: boolean;
    columnCount: number;
    taskCount: number;
    doneCount: number;
  }>;
  tasks: TaskItem[];
  taskStats?: {
    total: number;
    completed: number;
    overdue: number;
    dueSoon: number;
    orgTotal: number;
    orgCompleted: number;
    personalTotal: number;
    personalCompleted: number;
  };
}

export interface TaskComment {
  id: string;
  authorName: string;
  text: string;
  createdAtLabel: string;
}

export interface ChatMessage {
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
}
