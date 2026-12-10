import { projectMembersApi } from '../../projects/api/project.api';
import type { ProjectMember } from '../../projects/types/project.types';

/** Load only explicit members of the project so tasks cannot be assigned to non-project org members. */
export async function fetchAssignableMembers(
  projectId: string,
  token: string | null,
): Promise<ProjectMember[]> {
  try {
    const firstPage = await projectMembersApi.list(projectId, { page: 1, limit: 100 }, token);
    const totalPages = firstPage.pagination?.totalPages ?? 1;
    const allMembers = [...firstPage.data];

    if (totalPages > 1) {
      const remaining = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, i) =>
          projectMembersApi.list(projectId, { page: i + 2, limit: 100 }, token),
        ),
      );
      for (const pageRes of remaining) {
        allMembers.push(...pageRes.data);
      }
    }

    const byUserId = new Map<string, ProjectMember>();
    for (const member of allMembers) {
      if (member.user) {
        byUserId.set(member.userId, member);
      }
    }

    return Array.from(byUserId.values());
  } catch {
    return [];
  }
}
