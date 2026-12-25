import { StateSchema } from '@langchain/langgraph';
import { z } from 'zod';

export const TaskDraftSchema = z.object({
  targetTaskQuery: z.string().max(200).nullable(),
  title: z.string().max(200).nullable(),
  description: z.string().max(2000).nullable(),
  projectName: z.string().max(200).nullable(),
  boardName: z.string().max(200).nullable(),
  status: z.string().max(100).nullable(),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).nullable(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  estimateMinutes: z.number().min(0).nullable(),
});

export const ProjectDraftSchema = z.object({
  name: z.string().max(150).nullable(),
  description: z.string().max(2000).nullable(),
  workspaceScope: z.enum(['PERSONAL', 'ORGANIZATION']).nullable(),
  organizationName: z.string().max(200).nullable(),
  status: z.string().max(50).nullable(),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).nullable(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
});

export const TaskAgentState = new StateSchema({
  userId: z.string(),

  userPrompt: z.string(),
  aiResponse: z.string().default(''),
  shouldContinue: z
    .enum([
      'TASK_QUERY',
      'CREATE_TASK',
      'UPDATE_TASK',
      'CREATE_PROJECT',
      'CONTEXT_QUERY',
      'GREETING',
      'CLARIFY',
    ])
    .default('CLARIFY'),
  pendingTaskAction: z
    .enum(['CREATE_TASK', 'UPDATE_TASK'])
    .nullable()
    .default(null),
  taskDraft: TaskDraftSchema.default({
    targetTaskQuery: null,
    title: null,
    description: null,
    projectName: null,
    boardName: null,
    status: null,
    priority: null,
    startDate: null,
    dueDate: null,
    estimateMinutes: null,
  }),
  pendingProjectCreation: z.boolean().default(false),
  projectCreationNeedsClarification: z.boolean().default(false),
  projectDraft: ProjectDraftSchema.default({
    name: null,
    description: null,
    workspaceScope: null,
    organizationName: null,
    status: null,
    priority: null,
    startDate: null,
    dueDate: null,
  }),
  taskDraftValidated: z.boolean().default(false),
  taskWriteBlocked: z.boolean().default(false),
  resolvedTaskTarget: z
    .object({
      taskId: z.string().nullable(),
      projectId: z.string(),
      boardId: z.string(),
      boardColumnId: z.string().nullable(),
      title: z.string(),
    })
    .nullable()
    .default(null),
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
        projectName: z.string().nullable(),
        projectId: z.string().optional(),
        boardId: z.string().optional(),
        organizationId: z.string().nullable().optional(),
        organizationName: z.string().nullable().optional(),
        workspaceType: z.enum(['PERSONAL', 'ORGANIZATION']).nullable().optional(),
        priority: z.string().nullable(),
        status: z.string().nullable(),
        dueDate: z.string().nullable(),
      }),
    )
    .default([]),
  createdProject: z.object({
    projectId: z.string(),
    organizationId: z.string(),
    name: z.string(),
    workspaceType: z.enum(['PERSONAL', 'ORGANIZATION']),
  }).nullable().default(null),
});

export type TaskAgentStateType = typeof TaskAgentState.State;
