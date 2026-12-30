import { tool } from '@langchain/core/tools';
import type { StructuredTool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';
import { ProjectsService } from '../../../../../projects/projects.service.js';
import { CreateProjectDto } from '../../../../../projects/dto/create-project.dto.js';
import {
  ProjectPriority,
  ProjectStatus,
} from '../../../../../projects/entities/project.entity.js';

export function createProjectTool(
  projectsService: ProjectsService,
): StructuredTool {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string | undefined;

      if (!userId) {
        throw new Error('Authenticated user ID is missing.');
      }

      const dto: CreateProjectDto = {
        name: input.name,
        description: input.description,
        coverImageUrl: input.coverImageUrl,
        status: input.status,
        priority: input.priority,
        startDate: input.startDate,
        dueDate: input.dueDate,
      };

      const result = await projectsService.createProject(
        input.organizationId,
        userId,
        dto,
      );

      return JSON.stringify({
        success: true,
        message: 'Project created successfully.',
        data: result,
      });
    },
    {
      name: 'create_project',

      description: `
        Create a new project inside an existing organization.

        Required:
        - organizationId: Valid existing organization ID.
        - name: Project name (3-150 characters).

        Optional:
        - description
        - coverImageUrl
        - status
        - priority
        - startDate
        - dueDate

        IMPORTANT:
        - Use this tool when the user explicitly requests project creation.
        - Obtain organizationId from organization workspace information.
        - Never invent an organizationId.
        - The backend allows only organization OWNER and ADMIN
          to create projects.
        - Never bypass backend permissions.
        - If the target organization is ambiguous, ask the user.
        - Do not claim success unless the operation succeeds.

        The backend automatically creates a default board and
        its workflow columns when the project is created.
      `,

      schema: z.object({
        organizationId: z.string().uuid(),

        name: z.string().min(3).max(150),

        description: z.string().max(2000).optional(),

        coverImageUrl: z.string().url().max(500).optional(),

        status: z.enum(ProjectStatus).optional(),

        priority: z.enum(ProjectPriority).optional(),

        startDate: z.iso.date().optional(),

        dueDate: z.iso.date().optional(),
      }),
    },
  );
}
