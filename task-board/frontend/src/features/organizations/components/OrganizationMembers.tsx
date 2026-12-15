import { useEffect, useState } from 'react';
import { MembersListSkeleton } from '../../../components/ui/Skeleton';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { organizationMemberApi } from '../api/organization-member.api';
import { organizationApi } from '../api/organization.api';
import type { OrganizationMemberRecord } from '../types/organization-member.types';
import type { SentOrganizationInvitation } from '../types/organization.types';

interface OrganizationMembersProps {
  organizationId: string;
  canManage: boolean;
  isOwner: boolean;
  currentUserId: string;
  onLeft?: () => void;
}

export function OrganizationMembers({ organizationId, canManage, isOwner, currentUserId, onLeft }: OrganizationMembersProps) {
  const token = useAuthStore((s) => s.accessToken);
  const [members, setMembers] = useState<OrganizationMemberRecord[]>([]);
  const [transferCandidates, setTransferCandidates] = useState<OrganizationMemberRecord[]>([]);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [invitations, setInvitations] = useState<SentOrganizationInvitation[]>([]);
  const [invitationsPage, setInvitationsPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFeedback, setInviteFeedback] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const [inviting, setInviting] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);
  const [transferMemberId, setTransferMemberId] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [leaving, setLeaving] = useState(false);

  async function load(targetPage = page) {
    setLoading(true);
    setError(null);
    try {
      const [membersRes, invitationsRes] = await Promise.all([
        organizationMemberApi.list(organizationId, { page: targetPage, limit: 10, sortOrder: 'ASC' }, token),
        canManage
          ? organizationApi.getSentInvitations(organizationId, token)
          : Promise.resolve({ total: 0, invitations: [] as SentOrganizationInvitation[] }),
      ]);
      setMembers(membersRes.data);
      const nextMeta = membersRes.meta ?? {
        total: membersRes.data.length,
        page: targetPage,
        limit: 10,
        totalPages: 1,
      };
      setMeta({
        total: nextMeta.total,
        page: nextMeta.page,
        limit: nextMeta.limit,
        totalPages: Math.max(1, nextMeta.totalPages),
      });
      if (isOwner) {
        if (nextMeta.totalPages > 1) {
          const allRes = await organizationMemberApi.list(
            organizationId,
            { page: 1, limit: 100, sortOrder: 'ASC' },
            token,
          );
          setTransferCandidates(allRes.data);
        } else {
          setTransferCandidates(membersRes.data);
        }
      }
      setInvitations(invitationsRes.invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId, canManage, isOwner, token]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email) return;
    setInviting(true);
    setError(null);
    setInviteFeedback(null);
    try {
      const res = await organizationApi.sendInvitation(organizationId, { email }, token);
      if (res.emailSent) {
        toast.success('Invitation sent', res.invitation.email);
      } else {
        toast.warning('Invitation created', 'Email delivery failed; share link manually.');
      }
      setInviteEmail('');
      setInviteFeedback({
        type: res.emailSent ? 'success' : 'warning',
        text: res.emailSent
          ? `Invitation sent to ${res.invitation.email}.`
          : `Invitation created for ${res.invitation.email}, but email could not be sent.`,
      });
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send invitation';
      setError(msg);
      toast.error('Failed to send invitation', msg);
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(member: OrganizationMemberRecord, role: 'Admin' | 'Member') {
    setBusyMemberId(member.id);
    setError(null);
    try {
      await organizationMemberApi.updateRole(organizationId, member.id, { role }, token);
      toast.success('Member role updated');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role');
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleRemove(member: OrganizationMemberRecord) {
    if (!window.confirm(`Remove ${member.name || member.email} from this organization?`)) return;
    setBusyMemberId(member.id);
    setError(null);
    try {
      await organizationMemberApi.remove(organizationId, member.id, token);
      toast.info('Member removed');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove member');
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleCancelInvitation(invitationId: string) {
    setBusyInvitationId(invitationId);
    setError(null);
    try {
      await organizationApi.cancelInvitation(organizationId, invitationId, token);
      toast.info('Invitation cancelled');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel invitation');
    } finally {
      setBusyInvitationId(null);
    }
  }

  async function handleTransferOwnership(e: React.FormEvent) {
    e.preventDefault();
    if (!transferMemberId) return;
    if (!window.confirm('Transfer ownership? You will become an Admin.')) return;
    setTransferring(true);
    setError(null);
    try {
      await organizationMemberApi.transferOwnership(organizationId, { memberId: transferMemberId }, token);
      setTransferMemberId('');
      await load();
      onLeft?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transfer ownership');
    } finally {
      setTransferring(false);
    }
  }

  async function handleLeave() {
    if (!window.confirm('Leave this organization?')) return;
    setLeaving(true);
    setError(null);
    try {
      await organizationMemberApi.leave(organizationId, token);
      onLeft?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to leave organization');
    } finally {
      setLeaving(false);
    }
  }

  return (
    <section style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, color: '#1B1D2A' }}>Members</h2>
          <div style={{ color: '#6A6E85', fontSize: 14 }}>Manage organization members and invitations.</div>
        </div>
        {!isOwner && (
          <button
            type="button"
            className="btn-ghost"
            disabled={leaving}
            onClick={() => void handleLeave()}
            style={{ minHeight: 38, padding: '0 14px', color: '#B91C1C', borderColor: '#FECACA' }}
          >
            {leaving ? 'Leaving...' : 'Leave organization'}
          </button>
        )}
      </div>

      {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}

      {canManage && (
        <div style={{ display: 'grid', gap: 8 }}>
          <form onSubmit={handleInvite} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Invite by email"
              required
              style={{ flex: '1 1 240px', border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
            />
            <button className="btn-primary" type="submit" disabled={inviting} style={{ minHeight: 40, padding: '0 14px', opacity: inviting ? 0.7 : 1 }}>
              {inviting ? 'Sending...' : 'Send invite'}
            </button>
          </form>
          {inviteFeedback && (
            <div
              style={{
                fontSize: 13,
                borderRadius: 10,
                padding: '10px 12px',
                color: inviteFeedback.type === 'success' ? '#166534' : '#92400E',
                background: inviteFeedback.type === 'success' ? '#F0FDF4' : '#FFFBEB',
                border: `1px solid ${inviteFeedback.type === 'success' ? '#BBF7D0' : '#FDE68A'}`,
              }}
            >
              {inviteFeedback.text}
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gap: 8 }}>
        {loading ? (
          <MembersListSkeleton count={4} variant="organization" />
        ) : members.length === 0 ? (
          <div style={{ color: '#6A6E85', fontSize: 14 }}>No members found.</div>
        ) : (
          members.map((member) => {
            const busy = busyMemberId === member.id;
            const canChangeRole = isOwner && member.role !== 'Owner';
            const canRemove = canManage && member.role !== 'Owner' && !( !isOwner && member.role === 'Admin');
            return (
              <div key={member.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px', border: '1px solid #E7E5E0', borderRadius: 12, background: '#fff', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: '#1B1D2A' }}>{member.name || member.email}{member.userId === currentUserId ? ' (you)' : ''}</div>
                  <div style={{ fontSize: 13, color: '#6A6E85' }}>{member.email} · {member.role}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {canChangeRole && (
                    <select
                      value={member.role === 'Admin' ? 'Admin' : 'Member'}
                      disabled={busy}
                      onChange={(e) => void handleRoleChange(member, e.target.value as 'Admin' | 'Member')}
                      style={{ border: '1px solid #DDDBD3', borderRadius: 8, padding: '8px 10px', fontSize: 13 }}
                    >
                      <option value="Member">Member</option>
                      <option value="Admin">Admin</option>
                    </select>
                  )}
                  {canRemove && (
                    <button type="button" className="btn-ghost" disabled={busy} onClick={() => void handleRemove(member)} style={{ minHeight: 36, padding: '0 12px', color: '#B91C1C' }}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <Pagination
        showWhenSinglePage
        page={meta.page}
        totalPages={meta.totalPages}
        total={meta.total}
        pageSize={10}
        disabled={loading}
        onPageChange={(nextPage) => {
          setPage(nextPage);
          void load(nextPage);
        }}
      />

      {isOwner && transferCandidates.some((m) => m.role !== 'Owner') && (
        <form onSubmit={handleTransferOwnership} style={{ display: 'grid', gap: 8, padding: 14, border: '1px solid #FDE68A', background: '#FFFBEB', borderRadius: 12 }}>
          <div style={{ fontWeight: 600, color: '#92400E' }}>Transfer ownership</div>
          <div style={{ fontSize: 13, color: '#92400E' }}>Owner cannot leave directly. Transfer ownership first, then leave as Admin if needed.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={transferMemberId} onChange={(e) => setTransferMemberId(e.target.value)} style={{ flex: '1 1 240px', border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}>
              <option value="">Select member</option>
              {transferCandidates.filter((m) => m.role !== 'Owner').map((m) => (
                <option key={m.id} value={m.id}>{m.name || m.email} ({m.role})</option>
              ))}
            </select>
            <button type="submit" className="btn-ghost" disabled={transferring || !transferMemberId} style={{ minHeight: 40, padding: '0 14px' }}>
              {transferring ? 'Transferring...' : 'Transfer'}
            </button>
          </div>
        </form>
      )}

      {canManage && (() => {
        const sentPageSize = 5;
        const sentPaged = paginateItems(invitations, invitationsPage, sentPageSize);
        return (
          <div style={{ display: 'grid', gap: 8 }}>
            <h3 style={{ margin: '8px 0 0', fontSize: 16, color: '#1B1D2A' }}>Sent invitations</h3>
            {invitations.length === 0 ? (
              <div style={{ color: '#6A6E85', fontSize: 14 }}>No invitations.</div>
            ) : (
              <>
                {sentPaged.items.map((inv) => (
                  <div key={inv.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', border: '1px solid #E7E5E0', borderRadius: 10, background: '#fff', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 14, color: '#1B1D2A' }}>
                      {inv.email} <span style={{ color: '#6A6E85' }}>· {inv.status}</span>
                    </div>
                    {inv.status === 'Pending' && (
                      <button type="button" className="btn-ghost" disabled={busyInvitationId === inv.id} onClick={() => void handleCancelInvitation(inv.id)} style={{ minHeight: 34, padding: '0 12px' }}>
                        Cancel
                      </button>
                    )}
                  </div>
                ))}
                <Pagination
                  compact
                  showWhenSinglePage
                  page={sentPaged.page}
                  totalPages={sentPaged.totalPages}
                  total={sentPaged.total}
                  pageSize={sentPageSize}
                  onPageChange={setInvitationsPage}
                />
              </>
            )}
          </div>
        );
      })()}
    </section>
  );
}
