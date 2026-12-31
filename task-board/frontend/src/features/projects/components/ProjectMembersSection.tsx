import { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { MembersListSkeleton } from '../../../components/ui/Skeleton';
import { useProjectStore } from '../store/project.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { organizationMemberApi } from '../../organizations/api/organization-member.api';
import type { WorkspaceType } from '../../organizations/types/organization.types';
import { projectInvitationsApi } from '../api/project.api';
import { toast } from '../../../store/toast.store';
import type {
  PersonalCollaborator,
  ProjectInvitation,
  ProjectMember,
  ProjectMemberRole,
  ProjectPermissions,
} from '../types/project.types';

const roleOptions: ProjectMemberRole[] = ['Manager', 'Admin', 'Member', 'Viewer'];
const DEFAULT_INVITE_PERMISSIONS: ProjectPermissions = {
  canRead: true,
  canCreate: false,
  canEdit: false,
  canDelete: false,
};
const PERMISSION_OPTIONS = [
  { key: 'canRead', label: 'Read project', description: 'View project content' },
  { key: 'canCreate', label: 'Create', description: 'Create tasks, boards, files, and messages' },
  { key: 'canEdit', label: 'Edit', description: 'Update tasks, boards, and messages' },
  { key: 'canDelete', label: 'Delete', description: 'Delete tasks, boards, and files' },
] as const;

function PermissionFields({
  permissions,
  onChange,
  disabled,
}: {
  permissions: ProjectPermissions;
  onChange: (key: keyof ProjectPermissions, value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {PERMISSION_OPTIONS.map(({ key, label, description }) => (
        <label key={key} style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
          <input
            type="checkbox"
            checked={permissions[key]}
            disabled={disabled || key === 'canRead'}
            onChange={(event) => onChange(key, event.target.checked)}
            style={{ marginTop: 3 }}
          />
          <span style={{ display: 'grid', gap: 2 }}>
            <strong style={{ color: '#252840', fontSize: 13 }}>{label}</strong>
            <span style={{ color: '#6C7090', fontSize: 12 }}>{description}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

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
  isPersonalOwner?: boolean;
}

export function ProjectMembersSection({
  projectId,
  organizationId,
  workspaceType,
  organizationRole,
  isPersonalOwner = false,
}: ProjectMembersSectionProps) {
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
    updateMemberPermissions,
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
    isPersonalOwner ||
    organizationRole === 'Owner' ||
    organizationRole === 'Admin' ||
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
  const [sendingInvite, setSendingInvite] = useState(false);
  const [sentInvitations, setSentInvitations] = useState<ProjectInvitation[]>([]);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [permissionMember, setPermissionMember] = useState<ProjectMember | null>(null);
  const [memberPermissions, setMemberPermissions] = useState<ProjectPermissions>(
    DEFAULT_INVITE_PERMISSIONS,
  );
  const [invitePermissions, setInvitePermissions] = useState<ProjectPermissions>(
    DEFAULT_INVITE_PERMISSIONS,
  );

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
        if (!isPersonal && organizationId) {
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

  useEffect(() => {
    if (!isPersonal || !canManage) {
      setSentInvitations([]);
      return;
    }
    let cancelled = false;
    setInvitationsLoading(true);
    void projectInvitationsApi
      .listSent(projectId, accessToken)
      .then((response) => {
        if (!cancelled) setSentInvitations(response.invitations);
      })
      .catch((err) => {
        if (!cancelled) {
          setMembersError(
            err instanceof Error ? err.message : 'Failed to load project invitations',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setInvitationsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isPersonal, canManage, projectId, accessToken, setMembersError]);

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
      setSendingInvite(true);
      try {
        const response = await projectInvitationsApi.send(
          projectId,
          { email, permissions: invitePermissions },
          accessToken,
        );
        setSentInvitations((current) => [
          response.invitation,
          ...current.filter((invitation) => invitation.id !== response.invitation.id),
        ]);
        setInviteEmail('');
        setInvitePermissions(DEFAULT_INVITE_PERMISSIONS);
        setShowAdd(false);
        if (response.emailSent) {
          toast.success('Invitation sent', `An invitation was emailed to ${email}.`);
        } else {
          toast.warning(
            'Invitation created',
            'The invitation is pending, but no email was sent. The recipient can still find it in Project Invitations.',
          );
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to send project invitation';
        setMembersError(message);
        toast.error('Failed to send invitation', message);
      } finally {
        setSendingInvite(false);
      }
      return;
    }
    setMembersError(
      isPersonal
        ? 'Enter an email address to invite a collaborator.'
        : 'Select an organization member.',
    );
  }

  const canSubmitAdd =
    !membersAdding &&
    !sendingInvite &&
    (isPersonal ? Boolean(inviteEmail.trim()) : Boolean(selectedUserId));

  async function handleRoleChange(member: ProjectMember, role: ProjectMemberRole) {
    clearMembersError();
    await updateMemberRole(projectId, member.userId, { role });
  }

  function openPermissions(member: ProjectMember) {
    setMemberPermissions({
      canRead: member.canRead,
      canCreate: member.canCreate,
      canEdit: member.canEdit,
      canDelete: member.canDelete,
    });
    setPermissionMember(member);
  }

  async function handleSavePermissions() {
    if (!permissionMember) return;
    clearMembersError();
    const updated = await updateMemberPermissions(
      projectId,
      permissionMember.userId,
      memberPermissions,
    );
    if (updated) setPermissionMember(null);
  }

  async function handleCancelInvitation(invitation: ProjectInvitation) {
    clearMembersError();
    try {
      await projectInvitationsApi.cancel(projectId, invitation.id, accessToken);
      setSentInvitations((current) =>
        current.map((item) =>
          item.id === invitation.id ? { ...item, status: 'Cancelled' } : item,
        ),
      );
      toast.info('Invitation cancelled');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to cancel project invitation';
      setMembersError(message);
      toast.error('Failed to cancel invitation', message);
    }
  }

  async function handleRemoveMember() {
    if (!pendingRemove) return;
    clearMembersError();
    const ok = await removeMember(projectId, pendingRemove.userId);
    if (ok) setPendingRemove(null);
  }

  const pendingInvitations = sentInvitations.filter(
    (invitation) => invitation.status === 'Pending',
  );

  return (
    <section style={{ background: '#fff', border: '1px solid #E6E2F5', borderRadius: 16, padding: 24, display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, color: '#181A2C' }}>Project Members</h2>
          <div style={{ fontSize: 13, color: '#6C7090', marginTop: 4 }}>
            {membersPagination?.total ?? members.length} member{membersPagination?.total === 1 || members.length === 1 ? '' : 's'}
          </div>
        </div>
        {canManage && (
          <button
            className="btn-primary"
            onClick={() => {
              clearMembersError();
              setSelectedUserId('');
              setInviteEmail('');
              setInvitePermissions(DEFAULT_INVITE_PERMISSIONS);
              setShowAdd(true);
            }}
            style={{ minHeight: 38, padding: '0 14px' }}
          >
            {isPersonal ? '+ Invite by email' : '+ Add member'}
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) repeat(2, minmax(140px, 1fr))', gap: 10 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email..."
          aria-label="Search project members"
          style={{ border: '1px solid #DCD7EE', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
        />
        <Select
          value={roleFilter}
          onChange={(val) => {
            const nextRole = val as ProjectMemberRole | 'All';
            setRoleFilter(nextRole);
            void fetchMembers(projectId, {
              page: 1,
              limit: 10,
              search: search.trim() || undefined,
              role: nextRole === 'All' ? undefined : nextRole,
            });
          }}
          aria-label="Filter by role"
          fullWidth
          options={[
            { value: 'All', label: 'All roles' },
            ...roleOptions.map((r) => ({ value: r, label: r })),
          ]}
        />
      </div>

      {membersError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{membersError}</div>}

      {membersLoading ? (
        <MembersListSkeleton count={4} label="Loading project members" />
      ) : members.length === 0 ? (
        <div style={{ padding: '24px 0', color: '#6C7090', fontSize: 14, border: '1px dashed #DCD7EE', borderRadius: 12, textAlign: 'center' }}>
          No members found.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {members.map((member) => (
            <div key={member.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, border: '1px solid #E6E2F5', borderRadius: 12, background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#EDE9FE', color: '#5B21B6', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 }}>
                  {member.user?.name.charAt(0).toUpperCase() ?? member.userId.charAt(0).toUpperCase()}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: '#181A2C', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {member.user?.name ?? member.userId}
                  </div>
                  <div style={{ fontSize: 12, color: '#6C7090' }}>
                    {member.user?.email ?? '—'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {roleBadge(member.role)}
                {isPersonal ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => openPermissions(member)}
                    disabled={!canManage || membersUpdating}
                    style={{ minHeight: 32, padding: '0 10px', fontSize: 12, opacity: (!canManage || membersUpdating) ? 0.5 : 1 }}
                  >
                    Permissions
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => handleRoleChange(member, member.role === 'Viewer' ? 'Member' : 'Viewer')}
                    disabled={!canManage || membersUpdating}
                    style={{ minHeight: 32, padding: '0 10px', fontSize: 12, opacity: (!canManage || membersUpdating) ? 0.5 : 1 }}
                  >
                    Change role
                  </button>
                )}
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

      {isPersonal && canManage && (
        <div style={{ display: 'grid', gap: 10, borderTop: '1px solid #E6E2F5', paddingTop: 16 }}>
          <div>
            <h3 style={{ margin: 0, color: '#252840', fontSize: 15 }}>Pending invitations</h3>
            <p style={{ margin: '4px 0 0', color: '#6C7090', fontSize: 12 }}>
              Invited people only get access after accepting with their verified email.
            </p>
          </div>
          {invitationsLoading ? (
            <div style={{ color: '#6C7090', fontSize: 13 }}>Loading invitations…</div>
          ) : pendingInvitations.length === 0 ? (
            <div style={{ color: '#6C7090', fontSize: 13 }}>No pending invitations.</div>
          ) : (
            pendingInvitations.map((invitation) => (
              <div
                key={invitation.id}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, border: '1px solid #E6E2F5', borderRadius: 12 }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: '#252840', fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>
                    {invitation.email}
                  </div>
                  <div style={{ color: '#6C7090', fontSize: 12, marginTop: 4 }}>
                    Expires {new Date(invitation.expiresAt).toLocaleDateString()}
                    {' · '}
                    {[
                      invitation.permissions.canRead && 'Read',
                      invitation.permissions.canCreate && 'Create',
                      invitation.permissions.canEdit && 'Edit',
                      invitation.permissions.canDelete && 'Delete',
                    ].filter(Boolean).join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void handleCancelInvitation(invitation)}
                  disabled={membersDeleting}
                  style={{ minHeight: 32, padding: '0 10px', color: '#B91C1C' }}
                >
                  Cancel invite
                </button>
              </div>
            ))
          )}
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

      <Modal
        open={showAdd}
        title={isPersonal ? 'Invite to project' : 'Add project member'}
        onClose={() => { if (!membersAdding && !sendingInvite) setShowAdd(false); }}
      >
        <form onSubmit={(e) => { e.preventDefault(); void handleAddMember(); }} style={{ display: 'grid', gap: 14 }}>
          {isPersonal && (
            <>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#181A2C' }}>Invitee email</span>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  style={{ border: '1px solid #DCD7EE', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
                />
              </label>
              <p style={{ margin: 0, fontSize: 13, color: '#6C7090' }}>
                Invite an existing TaskBoard user or someone new. They must verify this email and accept before getting project access.
              </p>
              <div style={{ border: '1px solid #E6E2F5', borderRadius: 12, padding: 14 }}>
                <div style={{ marginBottom: 12, color: '#252840', fontSize: 14, fontWeight: 700 }}>
                  Project permissions
                </div>
                <PermissionFields
                  permissions={invitePermissions}
                  disabled={sendingInvite}
                  onChange={(key, value) =>
                    setInvitePermissions((current) => ({ ...current, [key]: value }))
                  }
                />
              </div>
            </>
          )}
          {!isPersonal && (
            <>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#181A2C' }}>
                  Organization member
                </span>
                <Select
                  value={selectedUserId}
                  onChange={setSelectedUserId}
                  aria-label="Select organization member"
                  disabled={candidatesLoading || membersAdding}
                  fullWidth
                  placeholder={
                    candidatesLoading
                      ? 'Loading members...'
                      : availableCandidates.length === 0
                        ? 'No available members'
                        : 'Select a member'
                  }
                  options={availableCandidates.map((candidate) => ({
                    value: candidate.id,
                    label: `${candidate.name || candidate.email} (${candidate.email})`,
                  }))}
                />
              </label>
              {candidatesError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{candidatesError}</div>}
              {!candidatesLoading && !candidatesError && availableCandidates.length === 0 && (
                <p style={{ margin: 0, fontSize: 13, color: '#6C7090' }}>
                  Every organization member is already on this project.
                </p>
              )}
              <p style={{ margin: 0, fontSize: 13, color: '#6C7090' }}>
                Choose a member of this organization to add to the project.
              </p>
            </>
          )}
          {membersError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{membersError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={() => { if (!membersAdding && !sendingInvite) setShowAdd(false); }} disabled={membersAdding || sendingInvite} style={{ minHeight: 38, padding: '0 14px', opacity: membersAdding || sendingInvite ? 0.7 : 1 }}>
              Cancel
            </button>
            <button className="btn-primary" type="submit" disabled={!canSubmitAdd} style={{ minHeight: 38, padding: '0 14px', opacity: canSubmitAdd ? 1 : 0.6 }}>
              {sendingInvite ? 'Sending...' : membersAdding ? 'Adding...' : isPersonal ? 'Send invitation' : 'Add member'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!permissionMember}
        title={`Permissions for ${permissionMember?.user?.name ?? permissionMember?.user?.email ?? 'member'}`}
        onClose={() => { if (!membersUpdating) setPermissionMember(null); }}
      >
        <div style={{ display: 'grid', gap: 16 }}>
          <PermissionFields
            permissions={memberPermissions}
            disabled={membersUpdating}
            onChange={(key, value) =>
              setMemberPermissions((current) => ({ ...current, [key]: value }))
            }
          />
          {membersError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{membersError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn-ghost"
              disabled={membersUpdating}
              onClick={() => setPermissionMember(null)}
              style={{ minHeight: 38, padding: '0 14px' }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={membersUpdating}
              onClick={() => void handleSavePermissions()}
              style={{ minHeight: 38, padding: '0 14px' }}
            >
              {membersUpdating ? 'Saving...' : 'Save permissions'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={!!pendingRemove} title="Remove member" onClose={() => { if (!membersDeleting) setPendingRemove(null); }}>
        <div style={{ display: 'grid', gap: 14 }}>
          <p style={{ margin: 0, fontSize: 14, color: '#4A4E6C', lineHeight: 1.5 }}>
            Remove <strong style={{ color: '#181A2C' }}>{pendingRemove?.user?.name ?? pendingRemove?.userId}</strong> from this project?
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
