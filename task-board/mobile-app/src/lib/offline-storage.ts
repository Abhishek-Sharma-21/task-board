import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { QueuedTaskEdit } from './offline-queue';
import type {
  BoardColumn,
  BoardWithColumns,
  DashboardOverviewResponse,
  MySpaceResponse,
  PersonalNotificationPreferences,
  ProjectItem,
  ProjectMemberItem,
  TaskItem,
  WorkspaceSummary,
} from '../types/models';
export type { QueuedTaskEdit } from './offline-queue';

export interface OfflineWorkspaceSnapshot {
  savedAt: number;
  personalWorkspace: WorkspaceSummary | null;
  organizations: {
    id: string;
    role: 'Owner' | 'Admin' | 'Member';
    organization: WorkspaceSummary;
  }[];
  activeWorkspaceId: string | null;
  mySpace: MySpaceResponse | null;
  dashboard: DashboardOverviewResponse | null;
  projects: (ProjectItem & { taskCount?: number })[];
  tasks: TaskItem[];
  boardColumns: Record<string, BoardColumn[]>;
  preferences: PersonalNotificationPreferences | null;
}

const WORKSPACE_KEY_PREFIX = 'taskboard:offline-workspace:';
const PROJECT_KEY_PREFIX = 'taskboard:offline-project:';
const PROJECT_INDEX_KEY_PREFIX = 'taskboard:offline-project-index:';
const QUEUE_KEY_PREFIX = 'taskboard:offline-task-edits:';

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return window.localStorage.getItem(key);
  }
  return AsyncStorage.getItem(key);
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    window.localStorage.setItem(key, value);
    return;
  }
  await AsyncStorage.setItem(key, value);
}

export async function readOfflineWorkspace(
  userId: string,
): Promise<OfflineWorkspaceSnapshot | null> {
  const raw = await getItem(`${WORKSPACE_KEY_PREFIX}${userId}`);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as OfflineWorkspaceSnapshot;
  return parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.projects)
    ? parsed
    : null;
}

export async function writeOfflineWorkspace(
  userId: string,
  snapshot: OfflineWorkspaceSnapshot,
): Promise<void> {
  await setItem(`${WORKSPACE_KEY_PREFIX}${userId}`, JSON.stringify(snapshot));
}

export interface OfflineProjectSnapshot {
  project: ProjectItem;
  boards: BoardWithColumns[];
  tasks: TaskItem[];
  members: ProjectMemberItem[];
  savedAt: number;
}

export async function readOfflineProject(
  userId: string,
  projectId: string,
): Promise<OfflineProjectSnapshot | null> {
  const raw = await getItem(`${PROJECT_KEY_PREFIX}${userId}:${projectId}`);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as OfflineProjectSnapshot;
  return parsed?.project?.id === projectId && Array.isArray(parsed.tasks)
    ? parsed
    : null;
}

export async function writeOfflineProject(
  userId: string,
  projectId: string,
  snapshot: OfflineProjectSnapshot,
): Promise<void> {
  await setItem(
    `${PROJECT_KEY_PREFIX}${userId}:${projectId}`,
    JSON.stringify(snapshot),
  );
  const indexKey = `${PROJECT_INDEX_KEY_PREFIX}${userId}`;
  const rawIndex = await getItem(indexKey);
  const parsedIndex: unknown = rawIndex ? JSON.parse(rawIndex) : [];
  const projectIds = Array.isArray(parsedIndex)
    ? parsedIndex.filter((id): id is string => typeof id === 'string')
    : [];
  if (!projectIds.includes(projectId)) {
    await setItem(indexKey, JSON.stringify([...projectIds, projectId]));
  }
}

export async function readOfflineTask(
  userId: string,
  taskId: string,
): Promise<TaskItem | null> {
  const rawIndex = await getItem(`${PROJECT_INDEX_KEY_PREFIX}${userId}`);
  if (!rawIndex) return null;
  const parsedIndex: unknown = JSON.parse(rawIndex);
  if (!Array.isArray(parsedIndex)) return null;
  const queued = await readQueuedTaskEdits(userId);
  for (const projectId of parsedIndex) {
    if (typeof projectId !== 'string') continue;
    const snapshot = await readOfflineProject(userId, projectId);
    const task = snapshot?.tasks.find((item) => item.id === taskId);
    if (!task || !snapshot) continue;
    const patch = queued.find((edit) => edit.taskId === taskId)?.patch;
    if (!patch) return task;
    const column = patch.boardColumnId
      ? snapshot.boards
          .find((board) => board.id === task.boardId)
          ?.columns.find((item) => item.id === patch.boardColumnId)
      : undefined;
    return {
      ...task,
      ...patch,
      ...(column
        ? {
            columnName: column.name,
            columnType: column.type,
            completedAt:
              column.type === 'DONE'
                ? task.completedAt ?? new Date().toISOString()
                : null,
          }
        : {}),
    };
  }
  return null;
}

export async function readQueuedTaskEdits(userId: string): Promise<QueuedTaskEdit[]> {
  const raw = await getItem(`${QUEUE_KEY_PREFIX}${userId}`);
  if (!raw) return [];
  const parsed = JSON.parse(raw) as QueuedTaskEdit[];
  return Array.isArray(parsed) ? parsed : [];
}

export async function writeQueuedTaskEdits(
  userId: string,
  edits: QueuedTaskEdit[],
): Promise<void> {
  await setItem(`${QUEUE_KEY_PREFIX}${userId}`, JSON.stringify(edits));
}

export async function readDueDateRemindersEnabled(userId: string): Promise<boolean> {
  return (await getItem(`taskboard:due-date-reminders:${userId}`)) === 'true';
}

export async function writeDueDateRemindersEnabled(
  userId: string,
  enabled: boolean,
): Promise<void> {
  await setItem(`taskboard:due-date-reminders:${userId}`, String(enabled));
}
