import { tool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';

import { TasksService } from '../../../../../tasks/tasks.service.js';
import { UpdateTaskDto } from '../../../../../tasks/dto/update-task.dto.js';
import { TaskPriority } from '../../../../../tasks/entities/task.entity.js';

export function createUpdateTaskTool(tasksService: TasksService) {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string | undefined;

      if (!userId) {
        throw new Error('Authenticated user ID is missing.');
      }

      const updatedTask = await tasksService.updateTask(
        input.projectId,
        input.boardId,
        input.taskId,
        userId,
        {
          title: input.title,
          description: input.description,
          boardColumnId: input.boardColumnId,
          priority: input.priority,
          startDate: input.startDate,
          dueDate: input.dueDate,
          parentTaskId: input.parentTaskId,
          estimateMinutes: input.estimateMinutes,
        } satisfies UpdateTaskDto,
      );

      return JSON.stringify({
        success: true,
        message: 'Task updated successfully.',
        task: updatedTask,
      });
    },
    {
      name: 'update_task',
      description: `
        Update an existing TaskBoard task.

        Supported fields:
        title, description, boardColumnId, priority,
        startDate, dueDate, parentTaskId and estimateMinutes.

        Rules:
        - Project ID, board ID and task ID are required.
        - If IDs are unknown, use fetch_tasks to find the task.
        - Never guess or invent IDs.
        - For status changes, use the actual boardColumnId.
        - Pass only fields requested by the user.
        - Ask for clarification if the target task is ambiguous.
        - Respect backend permissions and validation.
        - Follow the system prompt's confirmation rules before execution.
      `,
      schema: z
        .object({
          projectId: z.string().uuid(),
          boardId: z.string().uuid(),
          taskId: z.string().uuid(),

          title: z.string().min(1).max(200).optional(),
          description: z.string().max(2000).nullable().optional(),
          boardColumnId: z.string().uuid().optional(),
          priority: z.enum(TaskPriority).optional(),
          startDate: z.string().min(1).nullable().optional(),
          dueDate: z.string().min(1).nullable().optional(),
          parentTaskId: z.string().uuid().nullable().optional(),
          estimateMinutes: z.number().min(0).nullable().optional(),
        })
        .refine(
          (input) =>
            Object.keys(input).some(
              (key) => !['projectId', 'boardId', 'taskId'].includes(key),
            ),
          {
            message: 'At least one task field is required for update.',
          },
        ),
    },
  );
}
