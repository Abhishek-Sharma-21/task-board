export type TaskAgentWorkspace = 'ALL' | 'PERSONAL' | 'ORGANIZATION';

export type TaskAgentPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type TaskAgentStatus =
  'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CUSTOM';

export type TaskAgentDateFilter = 'TODAY' | 'TOMORROW' | 'OVERDUE' | string;

export interface TaskAgentFilter {
  workspaceType?: TaskAgentWorkspace;
  search?: string;
  priority?: TaskAgentPriority;
  status?: TaskAgentStatus;
}
