import { ChatOpenRouter } from '@langchain/openrouter';
import type { StructuredTool } from '@langchain/core/tools';
import type { TaskAgentStateType } from '../task-agent.state.js';
import { TASK_AGENT_SYSTEM_PROMPT } from '../task-agent.prompts.js';

export class TaskAgentNode {
  private readonly model;

  constructor(tools: StructuredTool[]) {
    this.model = new ChatOpenRouter({
      model: 'nvidia/nemotron-3.5-lightning:free',
      temperature: 0.7,
    }).bindTools(tools);
  }

  async execute(state: TaskAgentStateType) {
    const response = await this.model.invoke([
      {
        role: 'system',
        content: TASK_AGENT_SYSTEM_PROMPT,
      },
      ...state.messages,
    ]);

    return {
      messages: [response],
      aiResponse: typeof response.content === 'string' ? response.content : '',
    };
  }
}
