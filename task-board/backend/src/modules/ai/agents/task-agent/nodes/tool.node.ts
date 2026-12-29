import { ToolNode } from '@langchain/langgraph/prebuilt';
import type { StructuredTool } from '@langchain/core/tools';

export class TaskToolNode {
  private readonly node: ToolNode;

  constructor(tools: StructuredTool[]) {
    this.node = new ToolNode(tools);
  }

  async execute(state: any) {
    return this.node.invoke(state);
  }
}
