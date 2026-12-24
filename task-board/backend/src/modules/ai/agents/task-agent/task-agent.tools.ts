import { StateSchema } from '@langchain/langgraph';
import { z } from 'zod';

export const TaskAgentState = new StateSchema({
  userId: z.string(),

  userPrompt: z.string(),
  aiResponse: z.string().default(''),
  shouldContinue: z
    .enum(['TASK_QUERY', 'CONTEXT_QUERY', 'GREETING', 'CLARIFY'])
    .default('CLARIFY'),
  aiCallAttempt: z.number().default(0),
  clarifyQuery: z.string().default(''),

  taskQuery: z.string().default(''),

  workspaceType: z
    .enum(['ALL', 'PERSONAL', 'ORGANIZATION', 'PROJECT'])
    .default('ALL'),

  organizationId: z.string().nullable().default(null),
  projectId: z.string().nullable().default(null),

  taskStatus: z
    .enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'CUSTOM'])
    .nullable()
    .default(null),

  priority: z
    .enum(['Low', 'Medium', 'High', 'Urgent'])
    .nullable()
    .default(null),

  dateFilter: z.string().nullable().default(null),

  result: z
    .array(
      z.object({
        taskId: z.string(),
        taskName: z.string(),
        projectName: z.string(),
        projectId: z.string().optional(),
        boardId: z.string().optional(),
        organizationId: z.string().nullable().optional(),
        organizationName: z.string().nullable().optional(),
        workspaceType: z.enum(['PERSONAL', 'ORGANIZATION']).nullable().optional(),
        priority: z.string(),
        status: z.string(),
        dueDate: z.string().nullable(),
      }),
    )
    .default([]),
});

export type TaskAgentStateType = typeof TaskAgentState.State;
