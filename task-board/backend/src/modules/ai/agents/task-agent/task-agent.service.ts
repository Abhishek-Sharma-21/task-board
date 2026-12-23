import { Command, interrupt, StateGraph } from '@langchain/langgraph';
import { Injectable } from '@nestjs/common';
import { TaskAgentState, TaskAgentStateType } from './task-agent.tools.js';
import { ChatOpenRouter } from '@langchain/openrouter';
import { TasksService } from '../../../tasks/tasks.service.js';

//Enum Mapping Explicitly
import { WorkspaceType } from '../../../organizations/entities/organization.entity.js';
import { TaskPriority } from '../../../tasks/entities/task.entity.js';
import { BoardColumnType } from '../../../boards/entities/board-column.entity.js';

import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';

const WORKSPACE_TYPES = ['ALL', 'PERSONAL', 'ORGANIZATION', 'PROJECT'] as const;
const TASK_STATUSES = [
  'TODO',
  'IN_PROGRESS',
  'REVIEW',
  'DONE',
  'CUSTOM',
] as const;
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;

function pickEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | null {
  return typeof value === 'string' &&
    (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

@Injectable()
export class TaskAgentService {
  private graph;

  private model = new ChatOpenRouter({
    model: 'nvidia/nemotron-3.5-lightning:free',
    temperature: 0.7,
  });
  private checkpointer = PostgresSaver.fromConnString(
    process.env.DATABASE_URL!,
  );
  constructor(private readonly tasksService: TasksService) {
    this.graph = new StateGraph(TaskAgentState)
      .addNode('agent', this.agentNode.bind(this))
      // .addNode('responseApproval', this.responseApproval.bind(this))
      .addNode('actionExecution', this.actionExecution.bind(this))
      .addNode('aiattemptCall', this.attemptCall.bind(this))
      .addNode('clarification', this.clarifyQuery.bind(this))
      .addEdge('__start__', 'agent')
      .addConditionalEdges('agent', this.shouldContinue.bind(this), {
        actionExecution: 'actionExecution',
        attemptCall: 'aiattemptCall',
      })
      .addEdge('actionExecution', '__end__')
      .addConditionalEdges('aiattemptCall', this.routeAfterAttempt.bind(this), {
        clarifyQuery: 'clarification',
        end: '__end__',
      })
      .addEdge('clarification', 'agent')
      .compile({
        checkpointer: this.checkpointer,
      });
  }

  async onModuleInit() {
    await this.checkpointer.setup();
  }

  async invoke(
    userId: string,
    userPrompt: string,
    threadId: string,
    context?: { organizationId?: string; projectId?: string },
  ) {
    return this.graph.invoke(
      {
        userId,
        userPrompt,
        organizationId: context?.organizationId ?? null,
        projectId: context?.projectId ?? null,
        aiCallAttempt: 0,
        aiResponse: '',
        shouldContinue: false,
        clarifyQuery: '',
        taskQuery: '',
        workspaceType: 'ALL',
        taskStatus: null,
        priority: null,
        dateFilter: null,
        result: [],
      },
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );
  }

  async agentNode(state: TaskAgentStateType) {
    const result = await this.model.invoke([
      {
        role: 'system',
        content: `You are a TaskBoard Task Information AI Agent.

Your primary responsibility is to understand and handle user queries related to TaskBoard tasks, projects, organizations, priorities, due dates and task statuses.

You must analyze every user query and decide whether it is related to TaskBoard task information.

RULES:

1. TASKBOARD-RELATED QUERIES:

If the user's query is related to TaskBoard task information:

- Set shouldContinue to true.
- Understand the user's intention.
- Identify which task information the user wants.
- Identify the workspace scope.
- Identify task status, priority, and date filters if mentioned.
- Set aiResponse to an empty string.
- Do not generate SQL queries.
- Do not invent task information.
- Do not claim that tasks have already been fetched.

2. UNRELATED QUERIES:

If the user's query is unrelated to TaskBoard:

- Set shouldContinue to false.
- Set taskQuery to an empty string.
- Set aiResponse to:
  "Your query is unrelated to TaskBoard. I am a Task Information Agent and can only help you with your tasks, projects, organizations, priorities, and statuses."
- Do not answer the unrelated question.

3. UNCLEAR QUERIES:

If the user's query is unclear or insufficient to understand:

- Set shouldContinue to false.
- Set taskQuery to an empty string.
- Set aiResponse to a short message explaining what information needs clarification.
- Do not assume missing information.

4. WORKSPACE IDENTIFICATION:

Identify the workspace scope:

- ALL: User asks about all their tasks or does not specify a workspace.
- PERSONAL: User specifically asks about personal tasks.
- ORGANIZATION: User mentions a specific organization.
- PROJECT: User mentions a specific project (use the provided projectId if relevant).

5. TASK FILTERS:

Identify these filters when mentioned:

Status (use exact values):
- TODO
- IN_PROGRESS
- REVIEW
- DONE
- CUSTOM

Priority (use exact values):
- Low
- Medium
- High
- Urgent

Date:
- TODAY
- TOMORROW
- OVERDUE
- Specific date in YYYY-MM-DD format

taskQuery must be concise search keywords (task title, project, board, or organization names), not a full sentence.
- taskQuery must ONLY contain keywords for matching task title, project name, board name, or organization name (e.g. "landing page", "Apollo").
- NEVER put task status, priority, or date filter values in taskQuery. Those belong only in taskStatus, priority, and dateFilter.
- If the user only specifies filters (status, priority, date, workspace) without title/project/organization keywords, set taskQuery to "".

Examples:
- "Show my TODO tasks" -> taskQuery: "", taskStatus: "TODO"
- "High priority tasks in Website Redesign" -> taskQuery: "Website Redesign", priority: "High"
- "Overdue tasks" -> taskQuery: "", dateFilter: "OVERDUE"
- "Tasks assigned to me" -> taskQuery: ""

If a filter is not mentioned, return null.

6. PROVIDED CONTEXT:

organizationId: ${state.organizationId ?? 'None'}
projectId: ${state.projectId ?? 'None'}

7. OUTPUT FORMAT:

Return valid JSON only. Do not include Markdown code blocks or additional text.

{
  "shouldContinue": boolean,
  "taskQuery": "Concise keywords for task search",
  "workspaceType": "ALL | PERSONAL | ORGANIZATION | PROJECT",
  "taskStatus": "TODO | IN_PROGRESS | REVIEW | DONE | CUSTOM | null",
  "priority": "Low | Medium | High | Urgent | null",
  "dateFilter": "TODAY | TOMORROW | OVERDUE | YYYY-MM-DD | null",
  "aiResponse": "Response message or empty string"
}`,
      },
      {
        role: 'user',
        content: state.userPrompt,
      },
    ]);

    const text =
      typeof result.content === 'string'
        ? result.content
        : JSON.stringify(result.content);

    let parsedContent: Record<string, unknown>;
    try {
      parsedContent = JSON.parse(
        text.replace(/```json|```/gi, '').trim(),
      ) as Record<string, unknown>;
    } catch {
      return {
        shouldContinue: false,
        taskQuery: '',
        workspaceType: 'ALL',
        taskStatus: null,
        priority: null,
        dateFilter: null,
        aiResponse:
          'I could not understand your query. Please rephrase it with the task, project, or organization details.',
      };
    }

    return {
      shouldContinue: parsedContent.shouldContinue === true,
      taskQuery:
        typeof parsedContent.taskQuery === 'string'
          ? parsedContent.taskQuery
          : '',
      workspaceType:
        pickEnum(parsedContent.workspaceType, WORKSPACE_TYPES) ?? 'ALL',
      taskStatus: pickEnum(parsedContent.taskStatus, TASK_STATUSES),
      priority: pickEnum(parsedContent.priority, PRIORITIES),
      dateFilter:
        typeof parsedContent.dateFilter === 'string'
          ? parsedContent.dateFilter
          : null,
      aiResponse:
        typeof parsedContent.aiResponse === 'string'
          ? parsedContent.aiResponse
          : '',
    };
  }

  async actionExecution(state: TaskAgentStateType) {
    const filter: NonNullable<Parameters<TasksService['getMyTasks']>[1]> = {
      workspaceType:
        state.workspaceType === 'PERSONAL'
          ? WorkspaceType.PERSONAL
          : state.workspaceType === 'ORGANIZATION'
            ? WorkspaceType.ORGANIZATION
            : undefined,
      organizationId: state.organizationId ?? undefined,
      search: state.taskQuery || undefined,
      priority: state.priority
        ? {
            Low: TaskPriority.LOW,
            Medium: TaskPriority.MEDIUM,
            High: TaskPriority.HIGH,
            Urgent: TaskPriority.URGENT,
          }[state.priority]
        : undefined,
      status: state.taskStatus ? BoardColumnType[state.taskStatus] : undefined,
    };

    const response = await this.tasksService.getMyTasks(state.userId, filter);
    let tasks = Array.isArray(response) ? response : response.data;
    if (state.workspaceType === 'PROJECT' && state.projectId) {
      tasks = tasks.filter((task) => task.projectId === state.projectId);
    }
    const filteredTasks = tasks.filter((task) => {
      if (!state.dateFilter) return true;

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const dueDate = task.dueDate ? new Date(task.dueDate) : null;

      if (state.dateFilter === 'OVERDUE') {
        return (
          dueDate &&
          dueDate < today &&
          task.columnType !== BoardColumnType.DONE &&
          !task.completedAt
        );
      }

      if (!dueDate) return false;

      if (state.dateFilter === 'TODAY') {
        return dueDate.toDateString() === today.toDateString();
      }

      if (state.dateFilter === 'TOMORROW') {
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        return dueDate.toDateString() === tomorrow.toDateString();
      }

      return (
        dueDate.toDateString() === new Date(state.dateFilter).toDateString()
      );
    });

    const result = filteredTasks.slice(0, 20).map((task) => ({
      taskId: task.id,
      taskName: task.title,
      projectName: task.projectName,
      projectId: task.projectId,
      boardId: task.boardId,
      organizationId: task.organizationId,
      organizationName: task.organizationName,
      workspaceType: task.workspaceType,
      priority: task.priority,
      status: task.columnType,
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
    }));

    return {
      result,
      aiResponse: result.length
        ? `Found ${result.length} matching tasks.`
        : 'No matching tasks found.',
    };
  }

  async attemptCall(state: TaskAgentStateType) {
    return {
      aiCallAttempt: state.aiCallAttempt + 1,
    };
  }
  async clarifyQuery(state: TaskAgentStateType) {
    const feedback = interrupt({
      message: state.aiResponse || 'Could you please clarify your task query',
    });
    const userAnswer = typeof feedback === 'string' ? feedback : '';

    return {
      userPrompt: userAnswer,
      clarifyQuery: userAnswer,
    };
  }

  async isAwaitingClarification(threadId: string) {
    const snapshot = await this.graph.getState({
      configurable: {
        thread_id: threadId,
      },
    });

    return snapshot.tasks.some((task) => (task.interrupts?.length ?? 0) > 0);
  }

  async resumeChat(threadId: string, userAnswer: string) {
    return this.graph.invoke(
      new Command({
        resume: userAnswer,
      }),
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );
  }
  shouldContinue(state: TaskAgentStateType) {
    return state.shouldContinue ? 'actionExecution' : 'attemptCall';
  }
  routeAfterAttempt(state: TaskAgentStateType) {
    return state.aiCallAttempt < 4 ? 'clarifyQuery' : 'end';
  }
}
