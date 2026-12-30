import { tool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';
import { TasksService } from '../../../../../tasks/tasks.service.js';
import { WorkspaceType } from '../../../../../organizations/entities/organization.entity.js';
import { TaskPriority } from '../../../../../tasks/entities/task.entity.js';
import { BoardColumnType } from '../../../../../boards/entities/board-column.entity.js';

export function createFetchTasksTool(tasksService: TasksService) {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string | undefined;

      if (!userId) {
        throw new Error('Authenticated user ID is missing.');
      }

      const filters: Parameters<TasksService['getMyTasks']>[1] = {
        workspaceType: input.workspaceType,
        organizationId: input.organizationId,
        search: input.search,
        priority: input.priority,
        status: input.status,
        scheduled: input.scheduled,
        page: input.page,
        limit: input.limit,
      };

      const result = await tasksService.getMyTasks(userId, filters);

      return JSON.stringify(result);
    },
    {
      name: 'fetch_tasks',
      description:
        'Fetch tasks belonging to the authenticated user. Use this tool when the user asks to view, list, find or filter tasks. Supports workspace, organization, search, priority, status, scheduled state and pagination.',
      schema: z.object({
        workspaceType: z.enum(WorkspaceType).optional(),
        organizationId: z.string().optional(),
        search: z.string().optional(),
        priority: z.enum(TaskPriority).optional(),
        status: z.enum(BoardColumnType).optional(),
        scheduled: z.enum(['scheduled', 'unscheduled']).optional(),
        page: z.number().int().positive().optional(),
        limit: z.number().int().positive().max(200).optional(),
      }),
    },
  );
}
