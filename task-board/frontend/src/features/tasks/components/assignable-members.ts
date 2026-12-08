import { organizationMemberApi } from '../../organizations/api/organization-member.api';
import { projectMembersApi } from '../../projects/api/project.api';
import type { ProjectMember } from '../../projects/types/project.types';

/** Load project members and merge in organization members so any team member can be assigned to tasks. */
export async function fetchAssignableMembers(
  projectId: string,
  organizationId: string,
  token: string | null,
): Promise<ProjectMember[]> {
  const [projectRes, orgRes] = await Promise.allSettled([
    projectMembersApi.list(projectId, { page: 1, limit: 100 }, token),
    organizationId
      ? organizationMemberApi.list(organizationId, { page: 1, limit: 100 }, token)
      : Promise.resolve({ data: [] }),
  ]);

  const byUserId = new Map<string, ProjectMember>();

  if (projectRes.status === 'fulfilled') {
    for (const member of projectRes.value.data) {
      if (member.user) {
        byUserId.set(member.userId, member);
      }
    }
  }

  if (orgRes.status === 'fulfilled') {
    for (const orgMember of orgRes.value.data) {
      if (!byUserId.has(orgMember.userId)) {
        byUserId.set(orgMember.userId, {
          id: orgMember.id,
          projectId,
          userId: orgMember.userId,
          role: orgMember.role === 'Owner' ? 'Manager' : orgMember.role,
          joinedAt: orgMember.joinedAt,
          user: {
            id: orgMember.userId,
            name: orgMember.name,
            email: orgMember.email,
          },
        });
      }
    }
  }

  return Array.from(byUserId.values());
}
