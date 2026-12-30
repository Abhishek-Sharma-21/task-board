import { Injectable } from '@nestjs/common';
import type { StructuredTool } from '@langchain/core/tools';

import { createTaskAgentGraph } from './task-agent.graph.js';

import { TasksService } from '../../../tasks/tasks.service.js';
import { OrganizationsService } from '../../../organizations/organizations.service.js';
import { ProjectsService } from '../../../projects/projects.service.js';

import { AiMessage } from '../../entities/ai-message.entity.js';

import { createFetchTasksTool } from './tools/task-related-tools/fetch-tasks-tool.js';
import { createUpdateTaskTool } from './tools/task-related-tools/update-task-tool.js';
import { createPlanMyDayTool } from './tools/task-related-tools/plan-my-day-tool.js';
import { createReviewMyWeekTool } from './tools/task-related-tools/review-my-week-tool.js';
import { createProjectTool } from './tools/task-related-tools/create-task-tool.js';

import { createProjectWorkspaceTool } from './tools/project-related-tools/project-workspace-tool.js';
import { createUpdateProjectTool } from './tools/project-related-tools/update-project-tool.js';

import { createOrganizationWorkspaceTool } from './tools/organization-related-tools/create orgiantaiotn-workspace-tool.js';

@Injectable()
export class TaskAgentService {
  private readonly fetchTasksTool: StructuredTool;
  private readonly taskUpdateTool: StructuredTool;
  private readonly planMyDayTool: StructuredTool;
  private readonly reviewMyWeekTool: StructuredTool;

  private readonly projectCreationTool: StructuredTool;
  private readonly organizationWorkspaceTool: StructuredTool;
  private readonly projectWorkspaceTool: StructuredTool;
  private readonly projectUpdateTool: StructuredTool;

  private readonly graph;

  constructor(
    private readonly tasksService: TasksService,
    private readonly organizationsService: OrganizationsService,
    private readonly projectsService: ProjectsService,
  ) {
    // Task tools
    this.fetchTasksTool = createFetchTasksTool(this.tasksService);
    this.taskUpdateTool = createUpdateTaskTool(this.tasksService);
    this.planMyDayTool = createPlanMyDayTool(this.tasksService);
    this.reviewMyWeekTool = createReviewMyWeekTool(this.tasksService);

    // Project tools
    this.projectCreationTool = createProjectTool(this.projectsService);

    this.projectWorkspaceTool = createProjectWorkspaceTool(
      this.projectsService,
    );

    this.projectUpdateTool = createUpdateProjectTool(this.projectsService);

    // Organization tools
    this.organizationWorkspaceTool = createOrganizationWorkspaceTool(
      this.organizationsService,
    );

    // Register all available tools
    const tools: StructuredTool[] = [
      this.fetchTasksTool,
      this.taskUpdateTool,
      this.planMyDayTool,
      this.reviewMyWeekTool,
      this.projectCreationTool,
      this.organizationWorkspaceTool,
      this.projectWorkspaceTool,
      this.projectUpdateTool,
    ];

    // Create LangGraph
    this.graph = createTaskAgentGraph(tools);
  }

  async invoke(
    userId: string,
    userPrompt: string,
    history: AiMessage[] = [],
    signal?: AbortSignal,
  ) {
    signal?.throwIfAborted();

    const messages = history.map((message) => {
      const staticResponse = message.metadata?.staticResponse;

      return {
        role: message.role === 'USER' ? 'user' : 'assistant',
        content: staticResponse
          ? `${message.content}\n\nStructured result data from this assistant response:\n${JSON.stringify(staticResponse)}`
          : message.content,
      };
    });

    const result = await this.graph.invoke(
      {
        userId,
        userPrompt,
        messages,
      },
      {
        configurable: {
          userId,
        },
        signal,
      },
    );

    signal?.throwIfAborted();

    return {
      response: result.aiResponse,
      toolResults: result.toolResults,
    };
  }
}
