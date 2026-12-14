import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OrganizationRole } from '../organizations/entities/organization-member.entity.js';
import { WorkspaceType } from '../organizations/entities/organization.entity.js';
import { ProjectRole } from './entities/project-member.entity.js';
import { ProjectAccessService } from './project-access.service.js';

function setupService({
  project,
  organization,
  orgMembership = null,
  projectMembership = null,
}: {
  project: Record<string, unknown> | null;
  organization: Record<string, unknown> | null;
  orgMembership?: Record<string, unknown> | null;
  projectMembership?: Record<string, unknown> | null;
}) {
  const projectRepo = { findOne: vi.fn().mockResolvedValue(project) };
  const orgRepo = { findOne: vi.fn().mockResolvedValue(organization) };
  const orgMemberRepo = { findOne: vi.fn().mockResolvedValue(orgMembership) };
  const projectMemberRepo = {
    findOne: vi.fn().mockResolvedValue(projectMembership),
  };

  return new ProjectAccessService(
    projectRepo as never,
    orgRepo as never,
    orgMemberRepo as never,
    projectMemberRepo as never,
  );
}

describe('ProjectAccessService', () => {
  describe('PERSONAL workspace rules', () => {
    const personalOrg = {
      id: 'ws-abhishek',
      name: 'My Space',
      workspaceType: WorkspaceType.PERSONAL,
      ownerId: 'abhishek',
    };
    const projectA = {
      id: 'proj-a',
      organizationId: 'ws-abhishek',
      name: 'Project A',
    };

    it('allows personal owner full read, write, manage, and delete access', async () => {
      const svc = setupService({
        project: projectA,
        organization: personalOrg,
      });

      const readCtx = await svc.assertCanReadProject('proj-a', 'abhishek');
      expect(readCtx.isPersonal).toBe(true);
      expect(readCtx.isPersonalOwner).toBe(true);

      await expect(
        svc.assertCanManageBoardsOrMembers('proj-a', 'abhishek'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanWriteTasks('proj-a', 'abhishek'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanDeleteProject('proj-a', 'abhishek'),
      ).resolves.toBeDefined();
    });

    it('allows invited project Member to read and write tasks without org membership, but blocks managing/deleting project', async () => {
      const svc = setupService({
        project: projectA,
        organization: personalOrg,
        orgMembership: null,
        projectMembership: {
          projectId: 'proj-a',
          userId: 'rahul',
          role: ProjectRole.MEMBER,
        },
      });

      await expect(
        svc.assertCanReadProject('proj-a', 'rahul'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanWriteTasks('proj-a', 'rahul'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanManageBoardsOrMembers('proj-a', 'rahul'),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        svc.assertCanDeleteProject('proj-a', 'rahul'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('restricts invited project Viewer on personal project to read-only access', async () => {
      const svc = setupService({
        project: projectA,
        organization: personalOrg,
        projectMembership: {
          projectId: 'proj-a',
          userId: 'rahul',
          role: ProjectRole.VIEWER,
        },
      });

      await expect(
        svc.assertCanReadProject('proj-a', 'rahul'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanWriteTasks('proj-a', 'rahul'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks unauthorized users from reading another project in the same personal workspace', async () => {
      const svc = setupService({
        project: { id: 'proj-b', organizationId: 'ws-abhishek' },
        organization: personalOrg,
        projectMembership: null,
      });

      await expect(
        svc.assertCanReadProject('proj-b', 'rahul'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('ORGANIZATION workspace rules', () => {
    const teamOrg = {
      id: 'org-acme',
      name: 'Acme Inc',
      workspaceType: WorkspaceType.ORGANIZATION,
      ownerId: 'owner-1',
    };
    const teamProject = {
      id: 'proj-team',
      organizationId: 'org-acme',
      name: 'Website Redesign',
    };

    it('allows Organization ADMIN across org projects even without explicit ProjectMember row', async () => {
      const svc = setupService({
        project: teamProject,
        organization: teamOrg,
        orgMembership: {
          organizationId: 'org-acme',
          userId: 'admin-1',
          role: OrganizationRole.ADMIN,
        },
        projectMembership: null,
      });

      await expect(
        svc.assertCanReadProject('proj-team', 'admin-1'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanManageBoardsOrMembers('proj-team', 'admin-1'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanWriteTasks('proj-team', 'admin-1'),
      ).resolves.toBeDefined();
      await expect(
        svc.assertCanDeleteProject('proj-team', 'admin-1'),
      ).resolves.toBeDefined();
    });

    it('blocks unassigned Organization MEMBER from accessing a team project', async () => {
      const svc = setupService({
        project: teamProject,
        organization: teamOrg,
        orgMembership: {
          organizationId: 'org-acme',
          userId: 'member-1',
          role: OrganizationRole.MEMBER,
        },
        projectMembership: null,
      });

      await expect(
        svc.assertCanReadProject('proj-team', 'member-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('resolves project, organization, and both memberships in a single QueryBuilder round-trip when available', async () => {
      const qb = {
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        leftJoinAndMapOne: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue({
          id: 'proj-team',
          organizationId: 'org-acme',
          name: 'Website Redesign',
          organization: teamOrg,
          __orgMembership: {
            organizationId: 'org-acme',
            userId: 'admin-1',
            role: OrganizationRole.ADMIN,
          },
          __projectMembership: null,
        }),
      };
      const projectRepo = {
        findOne: vi.fn(),
        createQueryBuilder: vi.fn().mockReturnValue(qb),
      };
      const orgRepo = { findOne: vi.fn() };
      const orgMemberRepo = { findOne: vi.fn() };
      const projectMemberRepo = { findOne: vi.fn() };

      const svc = new ProjectAccessService(
        projectRepo as never,
        orgRepo as never,
        orgMemberRepo as never,
        projectMemberRepo as never,
      );

      const ctx = await svc.assertCanReadProject('proj-team', 'admin-1');

      expect(projectRepo.createQueryBuilder).toHaveBeenCalledWith('project');
      expect(qb.leftJoinAndMapOne).toHaveBeenCalledTimes(2);
      expect(projectRepo.findOne).not.toHaveBeenCalled();
      expect(orgRepo.findOne).not.toHaveBeenCalled();
      expect(orgMemberRepo.findOne).not.toHaveBeenCalled();
      expect(projectMemberRepo.findOne).not.toHaveBeenCalled();
      expect(ctx.orgMembership?.role).toBe(OrganizationRole.ADMIN);
      expect('__orgMembership' in ctx.project).toBe(false);
    });
  });
});
