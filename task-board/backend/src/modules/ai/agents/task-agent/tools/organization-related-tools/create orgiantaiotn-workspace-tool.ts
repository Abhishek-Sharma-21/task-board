import { tool } from '@langchain/core/tools';
import type { RunnableConfig } from '@langchain/core/runnables';
import { z } from 'zod';
import { OrganizationsService } from '../../../../../organizations/organizations.service.js';
import { WorkspaceType } from '../../../../../organizations/entities/organization.entity.js';
import { OrganizationRole } from '../../../../../organizations/entities/organization-member.entity.js';

export function createOrganizationWorkspaceTool(
  organizationsService: OrganizationsService,
) {
  return tool(
    async (input, config: RunnableConfig) => {
      const userId = config.configurable?.userId as string | undefined;

      if (!userId) {
        throw new Error('Authenticated user ID is missing.');
      }

      switch (input.action) {
        case 'LIST_ORGANIZATIONS': {
          const result = await organizationsService.getUserOrganizations(
            userId,
            {
              page: input.page ?? 1,
              limit: input.limit ?? 10,
              sortBy: 'createdAt',
              sortOrder: 'DESC',
              search: input.search,
              workspaceType: WorkspaceType.ORGANIZATION,
            },
          );

          return JSON.stringify(result);
        }

        case 'LIST_WORKSPACES': {
          const result = await organizationsService.getWorkspaces(userId);

          return JSON.stringify(result);
        }

        case 'ORGANIZATION_DETAILS': {
          if (!input.organizationId) {
            throw new Error('Organization ID is required.');
          }

          const result = await organizationsService.getOrganizationDetails(
            input.organizationId,
            userId,
          );

          return JSON.stringify(result);
        }

        case 'ORGANIZATION_MEMBERS': {
          if (!input.organizationId) {
            throw new Error('Organization ID is required.');
          }

          const result = await organizationsService.getOrganizationMembers(
            input.organizationId,
            userId,
            {
              page: input.page ?? 1,
              limit: input.limit ?? 10,
              sortBy: 'joinedAt',
              sortOrder: 'DESC',
              search: input.search,
              role: input.role,
            },
          );

          return JSON.stringify(result);
        }

        default:
          throw new Error('Unsupported organization action.');
      }
    },
    {
      name: 'organization_workspace',
      description: `
        Access organization and workspace information for the authenticated user.

        Available actions:

        1. LIST_ORGANIZATIONS:
           List organizations the user belongs to.

        2. LIST_WORKSPACES:
           List the user's personal workspace and organization workspaces.

        3. ORGANIZATION_DETAILS:
           Get details of a specific organization.

        4. ORGANIZATION_MEMBERS:
           Get members of a specific organization.

        Use organizationId when an action requires a specific organization.
        Use search to filter organizations or members.
        This tool is for organization and membership information.
        Use fetch_tasks for retrieving task information.
      `,
      schema: z.object({
        action: z.enum([
          'LIST_ORGANIZATIONS',
          'LIST_WORKSPACES',
          'ORGANIZATION_DETAILS',
          'ORGANIZATION_MEMBERS',
        ]),

        organizationId: z.string().optional(),

        page: z.number().int().positive().optional(),

        limit: z.number().int().positive().max(100).optional(),

        search: z.string().optional(),

        role: z.enum(OrganizationRole).optional(),
      }),
    },
  );
}
