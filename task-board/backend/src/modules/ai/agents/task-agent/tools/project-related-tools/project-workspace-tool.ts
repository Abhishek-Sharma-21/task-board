import { tool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';
import { ProjectsService } from '../../../../../projects/projects.service.js';
import {
  ProjectPriority,
  ProjectStatus,
} from '../../../../../projects/entities/project.entity.js';

export function createProjectWorkspaceTool(projectsService: ProjectsService) {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string | undefined;

      if (!userId) {
        throw new Error('Authenticated user ID is missing.');
      }

      switch (input.action) {
        case 'LIST_ORGANIZATION_PROJECTS': {
          if (!input.organizationId) {
            throw new Error('Organization ID is required.');
          }

          const result = await projectsService.getOrganizationProjects(
            input.organizationId,
            userId,
            {
              page: input.page ?? 1,
              limit: input.limit ?? 10,
              search: input.search,
              status: input.status,
              priority: input.priority,
            },
          );

          return JSON.stringify(result);
        }

        case 'LIST_SHARED_PROJECTS': {
          const result = await projectsService.getSharedWithMeProjects(userId, {
            page: input.page,
            limit: input.limit,
          });

          return JSON.stringify(result);
        }

        case 'PROJECT_DETAILS': {
          if (!input.projectId) {
            throw new Error('Project ID is required.');
          }

          const result = await projectsService.getProjectById(
            input.projectId,
            userId,
          );

          return JSON.stringify(result);
        }

        case 'LIST_PERSONAL_COLLABORATORS': {
          const result = await projectsService.getPersonalCollaborators(
            userId,
            input.search,
          );

          return JSON.stringify(result);
        }

        default:
          throw new Error('Unsupported project workspace action.');
      }
    },
    {
      name: 'project_workspace',

      description: `
  Access project and collaborator information for the authenticated user.

  Available actions:

  1. LIST_ORGANIZATION_PROJECTS:
     List projects inside a specific organization.
     Requires organizationId.
     Supports search, status, priority and pagination.

  2. LIST_SHARED_PROJECTS:
     List projects shared with the authenticated user.

  3. PROJECT_DETAILS:
     Get details of a specific project.
     Requires projectId.
     Access permissions are checked by ProjectsService.

  4. LIST_PERSONAL_COLLABORATORS:
     List collaborators in the user's personal workspace.
     Supports search by name or email.

  IMPORTANT PROJECT IDENTIFICATION RULES:

  - When the user wants to update, delete, or view a project
    but has not provided its projectId, first search for the
    project using the available listing actions.
  - Use the user's project name as the search parameter.
  - Retrieve the actual projectId from the search result.
  - Never invent or guess a projectId.
  - If multiple projects match, ask the user which project
    they mean.
  - If no project matches, inform the user.

  Use update_project for updating project information.
  Use fetch_tasks for task information.
  Use organization_workspace for organization information.
`,

      schema: z.object({
        action: z.enum([
          'LIST_ORGANIZATION_PROJECTS',
          'LIST_SHARED_PROJECTS',
          'PROJECT_DETAILS',
          'LIST_PERSONAL_COLLABORATORS',
        ]),

        organizationId: z.string().optional(),

        projectId: z.string().optional(),

        page: z.number().int().positive().optional(),

        limit: z.number().int().positive().max(100).optional(),

        search: z.string().optional(),

        status: z.enum(ProjectStatus).optional(),

        priority: z.enum(ProjectPriority).optional(),
      }),
    },
  );
}
