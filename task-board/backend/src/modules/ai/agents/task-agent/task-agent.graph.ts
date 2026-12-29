import { StateGraph, START, END } from '@langchain/langgraph';

import { AIMessage } from '@langchain/core/messages';

import { TaskAgentState } from './task-agent.state.js';
import { TaskAgentNode } from './nodes/agent.node.js';
import { TaskToolNode } from './nodes/tool.node.js';

export function createTaskAgentGraph(tools: any[]) {
  const agentNode = new TaskAgentNode(tools);
  const toolNode = new TaskToolNode(tools);

  const graph = new StateGraph(TaskAgentState)
    .addNode('agent', agentNode.execute.bind(agentNode))
    .addNode('tools', toolNode.execute.bind(toolNode))

    .addEdge(START, 'agent')

    .addConditionalEdges(
      'agent',
      (state) => {
        const lastMessage = state.messages[state.messages.length - 1];

        if (
          lastMessage instanceof AIMessage &&
          (lastMessage.tool_calls?.length ?? 0) > 0
        ) {
          return 'tools';
        }

        return END;
      },
      {
        tools: 'tools',
        [END]: END,
      },
    )

    .addEdge('tools', 'agent');

  return graph.compile();
}
