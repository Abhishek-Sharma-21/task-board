import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getReminderDate } from './task-reminder-date';
import type { TaskItem } from '../types/models';

const REMINDER_KIND = 'task-due-date-reminder';
let reminderSync: Promise<void> = Promise.resolve();

export async function syncTaskDueDateReminders(
  tasks: TaskItem[],
  enabled: boolean,
): Promise<void> {
  const operation = reminderSync.then(() => syncTaskDueDateRemindersNow(tasks, enabled));
  reminderSync = operation.catch(() => undefined);
  return operation;
}

async function syncTaskDueDateRemindersNow(
  tasks: TaskItem[],
  enabled: boolean,
): Promise<void> {
  if (Platform.OS === 'web') return;

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const existingByTask = new Map<string, Notifications.NotificationRequest[]>();
  for (const request of scheduled) {
    const data = request.content.data;
    if (data?.kind !== REMINDER_KIND || typeof data.taskId !== 'string') continue;
    const entries = existingByTask.get(data.taskId) ?? [];
    entries.push(request);
    existingByTask.set(data.taskId, entries);
  }

  const candidates = enabled
    ? tasks
        .filter((task) => task.dueDate && !task.completedAt && task.columnType !== 'DONE')
        .map((task) => ({ task, date: getReminderDate(task.dueDate!) }))
        .filter(
          (entry): entry is { task: TaskItem; date: Date } =>
            entry.date !== null && entry.date.getTime() > Date.now(),
        )
    : [];
  const candidateByTask = new Map(candidates.map(({ task, date }) => [task.id, { task, date }]));
  const taskIds = new Set(tasks.map((task) => task.id));

  for (const [taskId, requests] of existingByTask) {
    const candidate = candidateByTask.get(taskId);
    const matching = candidate
      ? requests.find((request) => request.content.data?.dueDate === candidate.task.dueDate)
      : undefined;
    if (enabled && !taskIds.has(taskId)) {
      continue;
    }
    for (const request of requests) {
      if (request.identifier !== matching?.identifier) {
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
      }
    }
    if (matching) candidateByTask.delete(taskId);
  }

  for (const { task, date } of candidateByTask.values()) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Task due tomorrow: ${task.title}`,
        body: task.projectName ? `Project: ${task.projectName}` : 'Open TaskBoard to review this task.',
        data: {
          kind: REMINDER_KIND,
          taskId: task.id,
          projectId: task.projectId,
          boardId: task.boardId,
          ...(task.organizationId ? { organizationId: task.organizationId } : {}),
          dueDate: task.dueDate,
          actionUrl: `/projects/${task.projectId}/tasks/${task.id}`,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
      },
    });
  }
}
