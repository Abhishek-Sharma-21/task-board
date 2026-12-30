import { tool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';

import { TasksService } from '../../../../../tasks/tasks.service.js';

function getDateInTimeZone(timeZone: string): string {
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

function getCurrentWeekRange(timeZone: string) {
  const today = getDateInTimeZone(timeZone);
  const date = new Date(`${today}T00:00:00.000Z`);

  const day = date.getUTCDay();
  const daysFromMonday = day === 0 ? 6 : day - 1;

  date.setUTCDate(date.getUTCDate() - daysFromMonday);

  const startDate = date.toISOString().slice(0, 10);

  date.setUTCDate(date.getUTCDate() + 6);

  return {
    startDate,
    endDate: date.toISOString().slice(0, 10),
  };
}

export function createReviewMyWeekTool(tasksService: TasksService) {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string | undefined;

      if (!userId) {
        throw new Error('Authenticated user ID is missing.');
      }

      const defaultRange = getCurrentWeekRange(input.timeZone);

      const startDate = input.startDate ?? defaultRange.startDate;
      const endDate = input.endDate ?? defaultRange.endDate;

      const tasks = await tasksService.getMyTasks(userId);

      return JSON.stringify({
        success: true,
        reviewPeriod: {
          startDate,
          endDate,
          timeZone: input.timeZone,
        },
        reviewInstructions: [
          'Count tasks completed during this period using completedAt.',
          'Identify tasks created during this period using createdAt.',
          'Identify incomplete tasks with due dates inside this period.',
          'Identify currently overdue incomplete tasks separately.',
          'Calculate completion statistics using actual task data.',
          'Analyse progress by project and organization.',
          'Include Personal workspace tasks.',
          'Analyse priority distribution and progress.',
          'Provide useful accomplishments, delays and bottlenecks.',
          'Suggest priorities for the following week.',
          'Never invent task information or statistics.',
          'Do not modify any tasks.',
          'Do not assume current task status represents its historical status.',
        ],
        historicalDataLimitations: [
          'Use completedAt to identify recorded completions during the review period.',
          'The current task data does not provide a complete historical status timeline.',
          'Do not claim that a task was pending at the end of a past week unless historical data confirms it.',
        ],
        tasks,
      });
    },
    {
      name: 'review_my_week',
      description: `
        Review the authenticated user's weekly TaskBoard progress.

        Use this tool when the user asks to review their week,
        analyse weekly productivity, summarize accomplishments
        or understand their weekly task progress.

        By default, review the current week from Monday to Sunday.
        If the user requests a different week, provide its exact
        startDate and endDate.

        Analyse completed tasks, newly created tasks, pending
        work, overdue tasks, priorities and project-wise progress.

        Include Personal and accessible Organization workspaces.
        Do not modify tasks.
      `,
      schema: z
        .object({
          startDate: z.string().date().optional(),
          endDate: z.string().date().optional(),
          timeZone: z.string().default('Asia/Kolkata'),
        })
        .refine(
          (input) =>
            (input.startDate === undefined && input.endDate === undefined) ||
            (input.startDate !== undefined && input.endDate !== undefined),
          {
            message: 'Provide both startDate and endDate, or neither.',
          },
        )
        .refine(
          (input) =>
            !input.startDate ||
            !input.endDate ||
            input.startDate <= input.endDate,
          {
            message: 'startDate must not be after endDate.',
          },
        ),
    },
  );
}
