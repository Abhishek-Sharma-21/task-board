import { tool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';

import { TasksService } from '../../../../../tasks/tasks.service.js';
import { WorkspaceType } from '../../../../../organizations/entities/organization.entity.js';

function getCurrentDate(timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

export function createPlanMyDayTool(tasksService: TasksService) {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string | undefined;

      if (!userId) {
        throw new Error('Authenticated user ID is missing.');
      }

      const today = getCurrentDate(input.timeZone);

      const filters: Parameters<TasksService['getMyTasks']>[1] = {
        workspaceType: input.workspaceType,
        organizationId: input.organizationId,
        page: 1,
        limit: 200,
      };

      const result = await tasksService.getMyTasks(userId, filters);

      return JSON.stringify({
        success: true,
        currentDate: today,
        timeZone: input.timeZone,

        planningInstructions: {
          objective: 'Create an intelligent daily task plan.',

          taskSelection: [
            'Identify incomplete tasks due today.',
            'Identify overdue incomplete tasks.',
            'Identify upcoming incomplete tasks.',
            'Identify incomplete tasks without due dates.',
          ],

          prioritization: [
            'Consider task priority.',
            'Consider due dates and overdue status.',
            'Consider task dependencies when available.',
            'Consider project and organization context.',
          ],

          fallbackRules: [
            'If tasks are due today, prioritize those tasks.',
            'If no tasks are due today, recommend 1 or 2 suitable upcoming tasks.',
            'Clearly explain that the recommended tasks are upcoming, not due today.',
            'If overdue tasks exist, highlight them separately.',
            'If no upcoming tasks exist, consider other incomplete tasks without due dates.',
            'If no incomplete tasks exist, tell the user they are all caught up.',
          ],

          restrictions: [
            'Do not assign fixed time slots.',
            'Do not invent task information.',
            'Do not include completed tasks.',
            'Do not modify existing tasks.',
            'Include project and organization names whenever available.',
            'Explain briefly why each task is recommended.',
          ],
        },

        tasks: result,
      });
    },
    {
      name: 'plan_my_day',

      description: `
        Generate an intelligent daily action plan for the authenticated user.

        Use this tool when the user asks to plan their day,
        organize their work, prioritize tasks or decide what
        they should work on next.

        Fetch tasks from the user's Personal and Organization
        workspaces, unless a specific workspace is requested.

        Consider today's date, task priority, deadlines,
        overdue tasks and dependencies when available.

        If there are no tasks due today, recommend 1 or 2
        suitable upcoming tasks instead.

        Include project and organization context whenever available.

        Do not assign fixed time slots or modify any tasks.
        This tool is for planning and recommendations only.
      `,

      schema: z.object({
        workspaceType: z.enum(WorkspaceType).optional(),

        organizationId: z.string().uuid().optional(),

        timeZone: z.string().default('Asia/Kolkata'),
      }),
    },
  );
}
