import { StateSchema, MessagesValue } from '@langchain/langgraph';
import { z } from 'zod';

export const TaskAgentState = new StateSchema({
  userId: z.string(),

  userPrompt: z.string(),

  messages: MessagesValue,

  toolResults: z.record(z.string(), z.unknown()).default({}),

  aiResponse: z.string().default(''),
});

export type TaskAgentStateType = typeof TaskAgentState.State;
