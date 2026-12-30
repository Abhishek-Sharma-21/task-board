import { tool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';
import { ProjectsService } from '../../../../../projects/projects.service.js';
import { UpdateProjectDto } from '../../../../../projects/dto/update-project.dto.js';
import {
  ProjectPriority,
  ProjectStatus,
} from '../../../../../projects/entities/project.entity.js';

export function createUpdateProjectTool(projectsService: ProjectsService) {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string;

      if (!userId) {
        throw new Error('User authentication context is missing.');
      }

      const updatedProject = await projectsService.updateProject(
        input.projectId,
        userId,
        {
          name: input.name,
          description: input.description,
          coverImageUrl: input.coverImageUrl,
          status: input.status,
          priority: input.priority,
          startDate: input.startDate,
          dueDate: input.dueDate,
          archived: input.archived,
        } satisfies UpdateProjectDto,
      );

      return JSON.stringify({
        success: true,
        message: 'Project updated successfully.',
        project: updatedProject,
      });
    },
    {
      name: 'update_project',

      description: `
  Update an existing TaskBoard project.

  Use this tool when the user wants to change project details,
  including name, description, cover image, status, priority,
  start date, due date, or archived state.

  Rules:
  - projectId is required.
  - If projectId is unknown, use project_workspace to find
    the project by name.
  - Never guess or invent project IDs.
  - If multiple projects match, ask the user to clarify.
  - Pass only the fields the user wants to update.
  - Do not modify unspecified fields.
  - Backend permissions and validation must be respected.
  - Confirm success only after receiving a successful result.

  Use the project creation tool for creating new projects.
`,

      schema: z
        .object({
          projectId: z.string().uuid().describe('ID of the project to update'),

          name: z.string().min(3).max(150).optional(),

          description: z.string().max(2000).nullable().optional(),

          coverImageUrl: z.string().url().max(500).nullable().optional(),

          status: z.nativeEnum(ProjectStatus).optional(),

          priority: z.nativeEnum(ProjectPriority).optional(),

          startDate: z.string().datetime().nullable().optional(),

          dueDate: z.string().datetime().nullable().optional(),

          archived: z.boolean().optional(),
        })
        .refine(
          (input) => Object.keys(input).some((key) => key !== 'projectId'),
          {
            message: 'At least one project field must be provided for update.',
          },
        ),
    },
  );
}
