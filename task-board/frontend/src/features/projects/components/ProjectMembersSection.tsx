import { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { MembersListSkeleton } from '../../../components/ui/Skeleton';
import { useProjectStore } from '../store/project.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { organizationMemberApi } from '../../organizations/api/organization-member.api';
import type { WorkspaceType } from '../../organizations/types/organization.types';
import { projectApi } from '../api/project.api';
import type { PersonalCollaborator, ProjectMember, ProjectMemberRole } from '../types/project.types';

const roleOptions: ProjectMemberRole[] = ['Manager', 'Admin', 'Member', 'Viewer'];

function roleBadge(role: ProjectMemberRole) {
  const styles: Record<ProjectMemberRole, { bg: string; color: string }> = {
    Manager: { bg: '#FEE2E2', color: '#991B1B' },
    Admin: { bg: '#DBEAFE', color: '#1D4ED8' },
    Member: { bg: '#DCFCE7', color: '#166534' },
    Viewer: { bg: '#F3F4F6', color: '#374151' },
  };
  const s = styles[role];
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: s.bg, color: s.color }}>
      {role}
    </span>
  );
}

interface ProjectMembersSectionProps {
  projectId: string;
  organizationId?: string;
  workspaceType?: WorkspaceType;
  organizationRole?: 'Owner' | 'Admin' | 'Member';
}

export function ProjectMembersSection({ projectId, organizationId, workspaceType, organizationRole }: ProjectMembersSectionProps) {
  const {
    members,
    membersPagination,
    membersLoading,
    membersAdding,
    membersUpdating,
    membersDeleting,
    membersError,
    fetchMembers,
    addMember,
    updateMemberRole,
    removeMember,
    clearMembersError,
    setMembersError,
  } = useProjectStore();

  const { user: currentUser, accessToken } = useAuthStore();
  const currentUserId = currentUser?.id ?? null;
  const isPersonal = workspaceType === 'PERSONAL';

  // Organization OWNER/ADMIN can manage all projects.
  // Otherwise, only project MANAGER/ADMIN can manage members.
  const canManage =
    (organizationRole === 'Owner' || organizationRole === 'Admin') ||
    (currentUserId !== null &&
      members.some(
        (m) => m.userId === currentUserId && (m.role === 'Manager' || m.role === 'Admin'),
      ));

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<ProjectMemberRole | 'All'>('All');
  const [showAdd, setShowAdd] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [candidates, setCandidates] = useState<PersonalCollaborator[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<ProjectMember | null>(null);

  useEffect(() => {
    void fetchMembers(projectId, { page: 1, limit: 10, search: undefined, role: undefined });
  }, [projectId, fetchMembers]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const trimmed = search.trim();
      void fetchMembers(projectId, {
        page: 1,
        limit: 10,
        search: trimmed || undefined,
        role: roleFilter === 'All' ? undefined : roleFilter,
      });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [search, roleFilter, projectId, fetchMembers]);

  useEffect(() => {
    if (!showAdd) return;
    let cancelled = false;
    setCandidates([]);
    setCandidatesError(null);
    setCandidatesLoading(true);
    void (async () => {
      try {
        let result: PersonalCollaborator[] = [];
        if (isPersonal) {
          result = (await projectApi.listPersonalCollaborators(accessToken)).data;
        } else if (organizationId) {
          const firstPage = await organizationMemberApi.list(
            organizationId,
            { page: 1, limit: 100, sortOrder: 'ASC' },
            accessToken,
          );
          const allOrgMembers = [...firstPage.data];
          const totalPages = firstPage.meta?.totalPages ?? 1;
          if (totalPages > 1) {
            const rest = await Promise.all(
              Array.from({ length: totalPages - 1 }, (_, i) =>
                organizationMemberApi.list(
                  organizationId,
                  { page: i + 2, limit: 100, sortOrder: 'ASC' },
                  accessToken,
                ),
              ),
            );
            for (const pageRes of rest) {
              allOrgMembers.push(...pageRes.data);
            }
          }
          result = allOrgMembers.map((m) => ({ id: m.userId, name: m.name, email: m.email }));
        }
        if (!cancelled) setCandidates(result);
      } catch (err) {
        if (!cancelled) {
          setCandidatesError(
            err instanceof Error ? err.message : 'Failed to load available members',
          );
        }
      } finally {
        if (!cancelled) setCandidatesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showAdd, isPersonal, organizationId, accessToken]);

  const existingUserIds = new Set(members.map((m) => m.userId));
  const availableCandidates = candidates.filter((c) => !existingUserIds.has(c.id));

  async function handleAddMember() {
    clearMembersError();
    const email = inviteEmail.trim();
    if (selectedUserId) {
      const created = await addMember(projectId, { userId: selectedUserId });
      if (created) {
        setSelectedUserId('');
        setInviteEmail('');
        setShowAdd(false);
      }
      return;
    }
    if (isPersonal && email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        setMembersError('Please enter a valid email address.');
        return;
      }
      const created = await addMember(projectId, { email });
      if (created) {
        setSelectedUserId('');
        setInviteEmail('');
        setShowAdd(false);
      }
      return;
    }
    setMembersError(
      isPersonal
        ? 'Select a collaborator or enter an email address.'
        : 'Select an organization member.',
    );
  }

  const canSubmitAdd = membersAdding
    ? false
    : Boolean(selectedUserId) || (isPersonal && Boolean(inviteEmail.trim()));

  async function handleRoleChange(member: ProjectMember, role: ProjectMemberRole) {
    clearMembersError();
    const updated = await updateMemberRole(projectId, member.userId, { role });
    if (!updated) {
      // revert handled by error state in store
    }
  }

  async function handleRemoveMember() {
    if (!pendingRemove) return;
    clearMembersError();
    const ok = await removeMember(projectId, pendingRemove.userId);
    if (ok) setPendingRemove(null);
  }

  return (
    <section style={{ background: '#fff', border: '1px solid #E7E5E0', borderRadius: 16, padding: 24, display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, color: '#1B1D2A' }}>Project Members</h2>
          <div style={{ fontSize: 13, color: '#6A6E85', marginTop: 4 }}>
            {membersPagination?.total ?? members.length} member{members.length === 1 ? '' : 's'}
          </div>
        </div>
        {canManage && (
          <button
            className="btn-primary"
            onClick={() => {
              clearMembersError();
              setSelectedUserId('');
              setInviteEmail('');
              setShowAdd(true);
            }}
            style={{ minHeight: 38, padding: '0 14px' }}
          >
            + Add member
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) repeat(2, minmax(140px, 1fr))', gap: 10 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email..."
          aria-label="Search project members"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
        />
        <select
          value={roleFilter}
          onChange={(e) => {
            const nextRole = e.target.value as ProjectMemberRole | 'All';
            setRoleFilter(nextRole);
            void fetchMembers(projectId, {
              page: 1,
              limit: 10,
              search: search.trim() || undefined,
              role: nextRole === 'All' ? undefined : nextRole,
            });
          }}
          aria-label="Filter by role"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, background: '#fff' }}
        >
          <option value="All">All roles</option>
          {roleOptions.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {membersError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{membersError}</div>}

      {membersLoading ? (
        <MembersListSkeleton count={4} label="Loading project members" />
      ) : members.length === 0 ? (
        <div style={{ padding: '24px 0', color: '#6A6E85', fontSize: 14, border: '1px dashed #DDDBD3', borderRadius: 12, textAlign: 'center' }}>
          No members found.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {members.map((member) => (
            <div key={member.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, border: '1px solid #E7E5E0', borderRadius: 12, background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#EDE9FE', color: '#5B21B6', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 }}>
                  {member.user?.name.charAt(0).toUpperCase() ?? member.userId.charAt(0).toUpperCase()}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: '#1B1D2A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {member.user?.name ?? member.userId}
                  </div>
                  <div style={{ fontSize: 12, color: '#6A6E85' }}>
                    {member.user?.email ?? '—'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {roleBadge(member.role)}
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handleRoleChange(member, member.role === 'Viewer' ? 'Member' : 'Viewer')}
                  disabled={!canManage || membersUpdating}
                  style={{ minHeight: 32, padding: '0 10px', fontSize: 12, opacity: (!canManage || membersUpdating) ? 0.5 : 1 }}
                >
                  Change role
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRemove(member)}
                  disabled={!canManage || membersDeleting}
                  style={{
                    minHeight: 32,
                    padding: '0 10px',
                    fontSize: 12,
                    borderRadius: 8,
                    border: '1px solid #FECACA',
                    background: '#FEF2F2',
                    color: '#B91C1C',
                    cursor: (!canManage || membersDeleting) ? 'not-allowed' : 'pointer',
                    opacity: (!canManage || membersDeleting) ? 0.5 : 1,
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {membersPagination && (
        <Pagination
          showWhenSinglePage
          page={membersPagination.page}
          totalPages={membersPagination.totalPages}
          total={membersPagination.total}
          pageSize={membersPagination.limit}
          disabled={membersLoading}
          onPageChange={(nextPage) =>
            void fetchMembers(projectId, {
              page: nextPage,
              limit: 10,
              search: search.trim() || undefined,
              role: roleFilter === 'All' ? undefined : roleFilter,
            })
          }
        />
      )}

      <Modal open={showAdd} title="Add project member" onClose={() => { if (!membersAdding) setShowAdd(false); }}>
        <form onSubmit={(e) => { e.preventDefault(); void handleAddMember(); }} style={{ display: 'grid', gap: 14 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>
              {isPersonal ? 'Collaborator' : 'Organization member'}
            </span>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              aria-label={isPersonal ? 'Select collaborator' : 'Select organization member'}
              disabled={candidatesLoading || membersAdding}
              style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, background: '#fff' }}
            >
              <option value="">
                {candidatesLoading
                  ? 'Loading members...'
                  : availableCandidates.length === 0
                    ? 'No available members'
                    : 'Select a member'}
              </option>
              {availableCandidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || c.email} ({c.email})
                </option>
              ))}
            </select>
          </label>
          {candidatesError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{candidatesError}</div>}
          {!isPersonal && !candidatesLoading && !candidatesError && availableCandidates.length === 0 && (
            <p style={{ margin: 0, fontSize: 13, color: '#6A6E85' }}>
              Every organization member is already on this project.
            </p>
          )}
          {isPersonal && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#6A6E85', fontSize: 12 }}>
                <span style={{ flex: 1, height: 1, background: '#E7E5E0' }} />
                or invite someone new
                <span style={{ flex: 1, height: 1, background: '#E7E5E0' }} />
              </div>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Email</span>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Enter user email"
                  style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
                />
              </label>
              <p style={{ margin: 0, fontSize: 13, color: '#6A6E85' }}>
                Collaborators are people already on your personal projects. New people must have a registered account.
              </p>
            </>
          )}
          {!isPersonal && (
            <p style={{ margin: 0, fontSize: 13, color: '#6A6E85' }}>
              Choose a member of this organization to add to the project.
            </p>
          )}
          {membersError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{membersError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={() => { if (!membersAdding) setShowAdd(false); }} disabled={membersAdding} style={{ minHeight: 38, padding: '0 14px', opacity: membersAdding ? 0.7 : 1 }}>
              Cancel
            </button>
            <button className="btn-primary" type="submit" disabled={!canSubmitAdd} style={{ minHeight: 38, padding: '0 14px', opacity: canSubmitAdd ? 1 : 0.6 }}>
              {membersAdding ? 'Adding...' : 'Add member'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!pendingRemove} title="Remove member" onClose={() => { if (!membersDeleting) setPendingRemove(null); }}>
        <div style={{ display: 'grid', gap: 14 }}>
          <p style={{ margin: 0, fontSize: 14, color: '#4A4E63', lineHeight: 1.5 }}>
            Remove <strong style={{ color: '#1B1D2A' }}>{pendingRemove?.user?.name ?? pendingRemove?.userId}</strong> from this project?
          </p>
          {membersError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{membersError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-ghost" disabled={membersDeleting} onClick={() => setPendingRemove(null)} style={{ minHeight: 38, padding: '0 14px' }}>
              Cancel
            </button>
            <button
              type="button"
              disabled={membersDeleting}
              onClick={() => void handleRemoveMember()}
              style={{ minHeight: 38, padding: '0 14px', borderRadius: 10, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', cursor: membersDeleting ? 'not-allowed' : 'pointer', opacity: membersDeleting ? 0.7 : 1 }}
            >
              {membersDeleting ? 'Removing...' : 'Remove member'}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
