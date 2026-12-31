import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { InvitationsListSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/store/auth.store';
import { toast } from '../../../store/toast.store';
import { projectInvitationsApi } from '../api/project.api';
import type { ProjectInvitation } from '../types/project.types';

const INVITATION_STATUS_STYLES: Record<
  ProjectInvitation['status'],
  { background: string; color: string }
> = {
  Pending: { background: '#FEF3C7', color: '#92400E' },
  Accepted: { background: '#DCFCE7', color: '#166534' },
  Rejected: { background: '#FEE2E2', color: '#991B1B' },
  Cancelled: { background: '#F3F4F6', color: '#4B5563' },
  Expired: { background: '#F3F4F6', color: '#4B5563' },
};

export function ProjectInvitationsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [sentInvitations, setSentInvitations] = useState<ProjectInvitation[]>([]);
  const [activeTab, setActiveTab] = useState<'received' | 'sent'>('received');
  const [loading, setLoading] = useState(true);
  const [sentLoading, setSentLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentError, setSentError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const requestedId = searchParams.get('invitationId');
  const invitationToken = searchParams.get('token');
  const requestedAction = searchParams.get('action');

  async function loadInvitations() {
    setLoading(true);
    setError(null);
    try {
      const response = await projectInvitationsApi.listReceived(accessToken);
      setInvitations(response.invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load project invitations');
    } finally {
      setLoading(false);
    }
  }

  async function loadSentInvitations() {
    setSentLoading(true);
    setSentError(null);
    try {
      const response = await projectInvitationsApi.listSentByMe(accessToken);
      setSentInvitations(response.invitations);
    } catch (err) {
      setSentError(err instanceof Error ? err.message : 'Failed to load sent invitations');
    } finally {
      setSentLoading(false);
    }
  }

  useEffect(() => {
    void loadInvitations();
  }, [accessToken]);

  useEffect(() => {
    if (activeTab === 'sent') void loadSentInvitations();
  }, [activeTab, accessToken]);

  function clearInvitationLink() {
    const next = new URLSearchParams(searchParams);
    next.delete('invitationId');
    next.delete('token');
    next.delete('action');
    setSearchParams(next, { replace: true });
  }

  async function respond(invitation: ProjectInvitation, accept: boolean) {
    setBusyId(invitation.id);
    setError(null);
    try {
      if (accept) {
        await projectInvitationsApi.accept(
          invitation.id,
          invitationToken ?? undefined,
          accessToken,
        );
        toast.success('Project invitation accepted');
        clearInvitationLink();
        navigate('/shared-with-me');
        return;
      }
      await projectInvitationsApi.reject(
        invitation.id,
        invitationToken ?? undefined,
        accessToken,
      );
      toast.info('Project invitation declined');
      clearInvitationLink();
      await loadInvitations();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to respond to project invitation';
      setError(message);
      toast.error('Invitation response failed', message);
    } finally {
      setBusyId(null);
    }
  }

  async function cancelInvitation(invitation: ProjectInvitation) {
    if (!invitation.project?.id) {
      setSentError('This invitation is no longer linked to a project.');
      return;
    }
    setBusyId(invitation.id);
    setSentError(null);
    try {
      await projectInvitationsApi.cancel(
        invitation.project.id,
        invitation.id,
        accessToken,
      );
      toast.success('Invitation cancelled');
      await loadSentInvitations();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to cancel invitation';
      setSentError(message);
      toast.error('Failed to cancel invitation', message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="tb-projects-shell">
      <div className="tb-dash-hero" style={{ padding: '16px 22px' }}>
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
            Personal project access
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.03em', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mail size={22} color="#5E4AE8" />
            Project invitations
          </h1>
          <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
            Review invitations you received or manage invitations you sent for your personal projects.
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Project invitations"
        style={{ display: 'flex', gap: 8, borderBottom: '1px solid #E6E2F5', paddingBottom: 10 }}
      >
        {(['received', 'sent'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            style={{
              border: 0,
              borderRadius: 10,
              padding: '9px 14px',
              background: activeTab === tab ? '#EDE9FE' : 'transparent',
              color: activeTab === tab ? '#5E4AE8' : '#5A5E7A',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {tab === 'received' ? 'Received' : 'Sent'}
          </button>
        ))}
      </div>

      {activeTab === 'received' && requestedAction && requestedId && (
        <div style={{ padding: 12, border: '1px solid #C7D2FE', borderRadius: 12, background: '#EEF2FF', color: '#3730A3', fontSize: 13 }}>
          The invitation link is ready. Confirm your choice below.
        </div>
      )}

      {activeTab === 'received' ? (
        <>
          {error && <div role="alert" style={{ color: '#B91C1C', fontSize: 14 }}>{error}</div>}
          <div className="tb-projects-panel">
            {loading ? (
              <InvitationsListSkeleton count={3} />
            ) : invitations.length === 0 ? (
              <div style={{ padding: 28, color: '#6C7090', textAlign: 'center' }}>
                No pending project invitations.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12, padding: 18 }}>
                {invitations.map((invitation) => {
                  const permissions = invitation.permissions;
                  return (
                    <article
                      key={invitation.id}
                      style={{ display: 'grid', gap: 12, padding: 18, border: '1px solid #E6E2F5', borderRadius: 14, background: '#fff' }}
                    >
                      <div>
                        <h2 style={{ margin: 0, color: '#181A2C', fontSize: 17 }}>
                          {invitation.project?.name ?? 'Personal project'}
                        </h2>
                        <p style={{ margin: '5px 0 0', color: '#6C7090', fontSize: 13 }}>
                          Invited by {invitation.invitedBy?.name ?? 'a TaskBoard user'} · {invitation.email}
                        </p>
                      </div>
                      <div style={{ color: '#4A4E6C', fontSize: 13 }}>
                        Permissions: {[
                          permissions.canRead && 'Read',
                          permissions.canCreate && 'Create',
                          permissions.canEdit && 'Edit',
                          permissions.canDelete && 'Delete',
                        ].filter(Boolean).join(', ')}
                        <span style={{ color: '#6C7090' }}>
                          {' '}· Expires {new Date(invitation.expiresAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        <button
                          type="button"
                          className="btn-ghost"
                          disabled={busyId === invitation.id}
                          onClick={() => void respond(invitation, false)}
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busyId === invitation.id}
                          onClick={() => void respond(invitation, true)}
                        >
                          {busyId === invitation.id ? 'Working…' : 'Accept'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {sentError && <div role="alert" style={{ color: '#B91C1C', fontSize: 14 }}>{sentError}</div>}
          <div className="tb-projects-panel">
            {sentLoading ? (
              <InvitationsListSkeleton count={3} />
            ) : sentInvitations.length === 0 ? (
              <div style={{ padding: 28, color: '#6C7090', textAlign: 'center' }}>
                You haven’t sent any project invitations yet.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12, padding: 18 }}>
                {sentInvitations.map((invitation) => {
                  const permissions = invitation.permissions;
                  const projectId = invitation.project?.id;
                  const organizationId = invitation.project?.organizationId;
                  return (
                    <article
                      key={invitation.id}
                      style={{ display: 'grid', gap: 12, padding: 18, border: '1px solid #E6E2F5', borderRadius: 14, background: '#fff' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                        <div>
                          <h2 style={{ margin: 0, color: '#181A2C', fontSize: 17 }}>
                            {invitation.project?.name ?? 'Personal project'}
                          </h2>
                          <p style={{ margin: '5px 0 0', color: '#6C7090', fontSize: 13 }}>
                            Invited {invitation.email} · {new Date(invitation.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          style={{
                            ...INVITATION_STATUS_STYLES[invitation.status],
                            borderRadius: 999,
                            padding: '6px 12px',
                            fontSize: 12,
                            fontWeight: 700,
                            lineHeight: 1.2,
                            height: 'fit-content',
                          }}
                        >
                          {invitation.status}
                        </span>
                      </div>
                      <div style={{ color: '#4A4E6C', fontSize: 13 }}>
                        Permissions: {[
                          permissions.canRead && 'Read',
                          permissions.canCreate && 'Create',
                          permissions.canEdit && 'Edit',
                          permissions.canDelete && 'Delete',
                        ].filter(Boolean).join(', ')}
                        {invitation.status === 'Pending' && (
                          <span style={{ color: '#6C7090' }}>
                            {' '}· Expires {new Date(invitation.expiresAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        {invitation.status === 'Pending' && invitation.project && (
                          <button
                            type="button"
                            className="btn-ghost"
                            disabled={busyId === invitation.id}
                            onClick={() => void cancelInvitation(invitation)}
                          >
                            {busyId === invitation.id ? 'Cancelling…' : 'Cancel invitation'}
                          </button>
                        )}
                        {invitation.status === 'Accepted' && projectId && organizationId && (
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => navigate(`/organizations/${organizationId}/projects/${projectId}?tab=members`)}
                          >
                            Manage access
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
