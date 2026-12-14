import type { BoardColumnType } from '../../boards/types/board.types';
import type { MyTaskItem, Task, TaskPriority } from '../types/task.types';

export const PRIORITY_CONFIG: Record<
  TaskPriority,
  { label: string; color: string; bg: string; rank: number }
> = {
  Urgent: { label: 'Urgent', color: '#B91C1C', bg: '#FEE2E2', rank: 4 },
  High: { label: 'High', color: '#B45309', bg: '#FEF3C7', rank: 3 },
  Medium: { label: 'Medium', color: '#1D4ED8', bg: '#DBEAFE', rank: 2 },
  Low: { label: 'Low', color: '#4B5563', bg: '#F3F4F6', rank: 1 },
};

export const COLUMN_TYPE_CONFIG: Record<
  BoardColumnType,
  { label: string; color: string; bg: string }
> = {
  TODO: { label: 'To Do', color: '#4B5563', bg: '#E5E7EB' },
  IN_PROGRESS: { label: 'In Progress', color: '#1D4ED8', bg: '#DBEAFE' },
  REVIEW: { label: 'Review', color: '#B45309', bg: '#FEF3C7' },
  DONE: { label: 'Done', color: '#047857', bg: '#D1FAE5' },
  CUSTOM: { label: 'Custom', color: '#6D28D9', bg: '#EDE9FE' },
};

export const COLOR_SWATCHES = [
  '#4F46E5',
  '#3B82F6',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#64748B',
];

const AVATAR_COLORS = [
  '#4F46E5',
  '#0284C7',
  '#059669',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#DB2777',
];

/** Format a date string into a compact localized label (e.g. "Dec 7"). */
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Normalize an API date string into `YYYY-MM-DD` for HTML date inputs. */
export function toDateInputValue(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

/** Return true if the task has a due date in the past and is not marked done. */
export function isTaskOverdue(
  task: Pick<Task, 'dueDate' | 'completedAt'>,
  columnType?: BoardColumnType,
): boolean {
  if (!task.dueDate || task.completedAt || columnType === 'DONE') return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  return due.getTime() < todayStart.getTime();
}

export const MINUTES_PER_DAY = 24 * 60;

function parseUtcDayMs(value: string): number | null {
  const normalized = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  const [y, m, d] = normalized.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d);
  return Number.isNaN(ms) ? null : ms;
}

/** Calculate whole days between start and due dates (minimum 1 day for same-day tasks); null if either date is missing or invalid. */
export function calculateDurationDays(
  startDate: string | null | undefined,
  dueDate: string | null | undefined,
): number | null {
  if (!startDate || !dueDate) return null;
  const startMs = parseUtcDayMs(startDate);
  const dueMs = parseUtcDayMs(dueDate);
  if (startMs === null || dueMs === null || dueMs < startMs) return null;
  const diffDays = Math.round((dueMs - startMs) / 86_400_000);
  return Math.max(1, diffDays);
}

/** Convert a user-entered days string into stored integer minutes (1 day = 1440 min). */
export function daysToEstimateMinutes(daysInput: string): number | null {
  const trimmed = daysInput.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (Number.isNaN(parsed) || parsed < 0) return null;
  return Math.round(parsed * MINUTES_PER_DAY);
}

/** Convert stored estimate minutes into a human-editable days string. */
export function estimateMinutesToDays(minutes: number | null | undefined): string {
  if (minutes == null || minutes < 0) return '';
  const days = minutes / MINUTES_PER_DAY;
  return Number.isInteger(days) ? String(days) : String(Number(days.toFixed(2)));
}

/** Format an estimate in minutes into a compact human-readable string (days when >= 1 day, hours/minutes otherwise). */
export function formatEstimate(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '';
  if (minutes >= MINUTES_PER_DAY) {
    const days = Math.floor(minutes / MINUTES_PER_DAY);
    const remHours = Math.floor((minutes % MINUTES_PER_DAY) / 60);
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

/** Extract up to two uppercase initials from a user's display name. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Pick a deterministic avatar background color from a user ID or name. */
export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/** Build the workspace-aware board route for a task (using `/personal/projects` for PERSONAL workspace tasks). */
export function getTaskBoardPath(
  task: Pick<MyTaskItem, 'workspaceType' | 'organizationId' | 'projectId' | 'boardId'>,
): string {
  return task.workspaceType === 'PERSONAL'
    ? `/personal/projects/${task.projectId}/board?boardId=${task.boardId}`
    : `/organizations/${task.organizationId}/projects/${task.projectId}/board?boardId=${task.boardId}`;
}
