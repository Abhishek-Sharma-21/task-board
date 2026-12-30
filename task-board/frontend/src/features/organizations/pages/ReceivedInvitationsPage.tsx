import { useEffect, useMemo, useState } from 'react';
import { Mail } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { InvitationsListSkeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { organizationApi } from '../api/organization.api';
import { useOrganizationStore } from '../store/organization.store';
import type { ReceivedOrganizationInvitation } from '../types/organization.types';

function isEmailVerificationError(message: string) {
  return /verify your email/i.test(message);
}

export function ReceivedInvitationsPage() {
  const token = useAuthStore((s) => s.accessToken);
  const fetchOrganizations = useOrganizationStore((s) => s.fetchOrganizations);
  const [searchParams, setSearchParams] = useSearchParams();
  const [invitations, setInvitations] = useState<ReceivedOrganizationInvitation[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const requestedInvitationId = searchParams.get('invitationId');
  const requestedAction = searchParams.get('action');

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationApi.getReceivedInvitations(token);
      setInvitations(res.invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invitations');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [token]);

  const requestedInvitation = useMemo(
    () => invitations.find((inv) => inv.id === requestedInvitationId) ?? null,
    [invitations, requestedInvitationId],
  );

  useEffect(() => {
    if (!requestedInvitationId || !requestedAction) return;
    if (requestedAction !== 'accept' && requestedAction !== 'reject') return;
    if (loading) return;

    if (!requestedInvitation) {
      setActionNotice('This invitation link is no longer pending. It may be expired, already handled, or unavailable for this account.');
      return;
    }

    setActionNotice(
      requestedAction === 'accept'
        ? `Email link requested acceptance for "${requestedInvitation.organization.name}". Confirm below.`
        : `Email link requested rejection for "${requestedInvitation.organization.name}". Confirm below.`,
    );
  }, [loading, requestedAction, requestedInvitation, requestedInvitationId]);

  function clearRequestedAction() {
    if (!requestedInvitationId && !requestedAction) return;
    const next = new URLSearchParams(searchParams);
    next.delete('invitationId');
    next.delete('action');
    setSearchParams(next, { replace: true });
  }

  async function handleAccept(id: string) {
    setBusyId(id);
    setError(null);
    setActionNotice(null);
    try {
      await organizationApi.acceptInvitation(id, token);
      toast.success('Invitation accepted');
      await fetchOrganizations({ limit: 100, sortBy: 'createdAt', sortOrder: 'DESC' });
      if (requestedInvitationId === id) clearRequestedAction();
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to accept invitation';
      setError(msg);
      toast.error('Failed to accept invitation', msg);
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(id: string) {
    setBusyId(id);
    setError(null);
    setActionNotice(null);
    try {
      await organizationApi.rejectInvitation(id, token);
      toast.info('Invitation declined');
      if (requestedInvitationId === id) clearRequestedAction();
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reject invitation';
      setError(msg);
      toast.error('Failed to reject invitation', msg);
    } finally {
      setBusyId(null);
    }
  }

  const needsEmailVerification = !!error && isEmailVerificationError(error);
  const invitationsPageSize = 7;
  const pagedInvitations = paginateItems(invitations, page, invitationsPageSize);

  return (
    <div className="tb-projects-shell">
      <div className="tb-dash-hero" style={{ padding: '16px 22px' }}>
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
            Invitations
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.03em' }}>
            Received invitations
          </h1>
          <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
            Review and respond to organization invitations sent to your account.
          </div>
        </div>
      </div>

      {actionNotice && (
        <div
          style={{
            color: '#1D4ED8',
            background: '#EFF6FF',
            border: '1px solid #BFDBFE',
            borderRadius: 14,
            padding: '12px 16px',
            fontSize: 13,
            display: 'grid',
            gap: 4,
          }}
        >
          <div style={{ fontWeight: 700 }}>Invitation link</div>
          <div>{actionNotice}</div>
        </div>
      )}

      {error && (
        <div
          style={{
            color: needsEmailVerification ? '#92400E' : '#B91C1C',
            background: needsEmailVerification ? '#FFFBEB' : '#FEF2F2',
            border: `1px solid ${needsEmailVerification ? '#FDE68A' : '#FECACA'}`,
            borderRadius: 14,
            padding: '12px 16px',
            fontSize: 13,
            display: 'grid',
            gap: 4,
          }}
        >
          <div style={{ fontWeight: 700 }}>{needsEmailVerification ? 'Email verification required' : 'Action failed'}</div>
          <div>{error}</div>
          {needsEmailVerification && <div>Verify the invited email address, then try accepting or rejecting the invitation again.</div>}
        </div>
      )}

      <section className="tb-projects-panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <span className="tb-icon-chip" aria-hidden="true">
              <Mail size={17} />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: '#181A2C' }}>Pending Invitations</h2>
              <div style={{ fontSize: 12.5, color: '#6C7090', marginTop: 2 }}>
                {invitations.length} invitation{invitations.length === 1 ? '' : 's'} · {invitationsPageSize} per page
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <InvitationsListSkeleton count={4} />
        ) : invitations.length === 0 ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              color: '#6C7090',
              background: '#FCFBFF',
              border: '1.5px dashed #DCD7EE',
              borderRadius: 16,
              padding: 28,
              fontSize: 14,
              textAlign: 'center',
            }}
          >
            <span className="tb-icon-chip" aria-hidden="true">
              <Mail size={18} />
            </span>
            <strong style={{ color: '#181A2C', fontSize: 15 }}>All caught up</strong>
            <span>No pending invitations right now.</span>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            {pagedInvitations.items.map((inv) => {
              const busy = busyId === inv.id;
              const expiresAt = new Date(inv.expiresAt);
              const expired = Number.isNaN(expiresAt.getTime()) ? false : expiresAt.getTime() <= Date.now();
              const requested = inv.id === requestedInvitationId;
              const requestedAccept = requested && requestedAction === 'accept';
              const requestedReject = requested && requestedAction === 'reject';
              return (
                <div
                  key={inv.id}
                  className="tb-dash-org-row"
                  style={{
                    background: requested ? 'linear-gradient(180deg, #F4F7FF 0%, #EDF2FF 100%)' : undefined,
                    borderColor: requested ? '#93C5FD' : undefined,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <span
                      style={{
                        width: 40,
                        height: 40,
                        flex: 'none',
                        borderRadius: 12,
                        background: 'linear-gradient(145deg, #8B7BFF 0%, #5B46E8 100%)',
                        color: '#FFFFFF',
                        fontSize: 14,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 6px 14px rgba(91, 70, 232, 0.24)',
                      }}
                    >
                      {inv.organization.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14.5, color: '#181A2C' }}>
                        {inv.organization.name}
                        {requested ? ' · From email link' : ''}
                      </div>
                      <div style={{ fontSize: 12.5, color: expired ? '#DC2626' : '#6C7090' }}>
                        Invited to {inv.email} · {expired ? 'Expired' : 'Expires'}{' '}
                        {expiresAt.getDate()}/{expiresAt.getMonth() + 1}/{expiresAt.getFullYear()}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className={requestedReject ? 'btn-primary' : 'btn-ghost'}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReject(inv.id)}
                      style={{
                        minHeight: 36,
                        padding: '0 14px',
                        fontSize: 13,
                        ...(requestedReject ? { background: '#DC2626', borderColor: '#DC2626' } : {}),
                      }}
                    >
                      {expired ? 'Dismiss' : 'Reject'}
                    </button>
                    <button
                      className="btn-primary"
                      type="button"
                      disabled={busy || expired}
                      onClick={() => void handleAccept(inv.id)}
                      style={{
                        minHeight: 36,
                        padding: '0 14px',
                        fontSize: 13,
                        opacity: busy || expired ? 0.7 : 1,
                        ...(requestedAccept ? { boxShadow: '0 0 0 3px rgba(94,74,232,0.22)' } : {}),
                      }}
                    >
                      {busy ? 'Please wait...' : expired ? 'Expired' : 'Accept'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="tb-projects-footer">
          <Pagination
            showWhenSinglePage
            page={pagedInvitations.page}
            totalPages={pagedInvitations.totalPages}
            total={pagedInvitations.total}
            pageSize={invitationsPageSize}
            disabled={loading}
            onPageChange={setPage}
          />
        </div>
      </section>
    </div>
  );
}
