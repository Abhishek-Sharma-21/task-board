import { useEffect, useMemo, useState } from 'react';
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
  const invitationsPageSize = 8;
  const pagedInvitations = paginateItems(invitations, page, invitationsPageSize);

  return (
    <div style={{ padding: 24, maxWidth: 920, display: 'grid', gap: 20 }}>
      <div>
        <div style={{ fontSize: 13, color: '#6A6E85', marginBottom: 4 }}>Invitations</div>
        <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.2, color: '#1B1D2A' }}>Received invitations</h1>
      </div>

      {actionNotice && (
        <div
          style={{
            color: '#1D4ED8',
            background: '#EFF6FF',
            border: '1px solid #BFDBFE',
            borderRadius: 12,
            padding: '12px 14px',
            fontSize: 13,
            display: 'grid',
            gap: 4,
          }}
        >
          <div style={{ fontWeight: 600 }}>Invitation link</div>
          <div>{actionNotice}</div>
        </div>
      )}

      {error && (
        <div
          style={{
            color: needsEmailVerification ? '#92400E' : '#B91C1C',
            background: needsEmailVerification ? '#FFFBEB' : '#FEF2F2',
            border: `1px solid ${needsEmailVerification ? '#FDE68A' : '#FECACA'}`,
            borderRadius: 12,
            padding: '12px 14px',
            fontSize: 13,
            display: 'grid',
            gap: 4,
          }}
        >
          <div style={{ fontWeight: 600 }}>{needsEmailVerification ? 'Email verification required' : 'Action failed'}</div>
          <div>{error}</div>
          {needsEmailVerification && <div>Verify the invited email address, then try accepting or rejecting the invitation again.</div>}
        </div>
      )}

      <div style={{ display: 'grid', gap: 10 }}>
        {loading ? (
          <InvitationsListSkeleton count={3} />
        ) : invitations.length === 0 ? (
          <div style={{ color: '#6A6E85', background: '#fff', border: '1px solid #E7E5E0', borderRadius: 12, padding: 16 }}>
            No pending invitations.
          </div>
        ) : (
          pagedInvitations.items.map((inv) => {
            const busy = busyId === inv.id;
            const expiresAt = new Date(inv.expiresAt);
            const expired = Number.isNaN(expiresAt.getTime()) ? false : expiresAt.getTime() <= Date.now();
            const requested = inv.id === requestedInvitationId;
            const requestedAccept = requested && requestedAction === 'accept';
            const requestedReject = requested && requestedAction === 'reject';
            return (
              <div key={inv.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, background: requested ? '#F8FAFF' : '#fff', border: `1px solid ${requested ? '#93C5FD' : '#E7E5E0'}`, borderRadius: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'grid', gap: 2 }}>
                  <div style={{ fontWeight: 600, color: '#1B1D2A' }}>{inv.organization.name}{requested ? ' · From email link' : ''}</div>
                  <div style={{ fontSize: 13, color: expired ? '#B91C1C' : '#6A6E85' }}>
                    Invited to {inv.email} · {expired ? 'Expired' : 'Expires'} {expiresAt.getDate()}/{expiresAt.getMonth() + 1}/{expiresAt.getFullYear()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className={requestedReject ? 'btn-primary' : 'btn-ghost'} type="button" disabled={busy} onClick={() => void handleReject(inv.id)} style={{ minHeight: 38, padding: '0 14px', ...(requestedReject ? { background: '#DC2626', borderColor: '#DC2626' } : {}) }}>
                    {expired ? 'Dismiss' : 'Reject'}
                  </button>
                  <button className="btn-primary" type="button" disabled={busy || expired} onClick={() => void handleAccept(inv.id)} style={{ minHeight: 38, padding: '0 14px', opacity: busy || expired ? 0.7 : 1, ...(requestedAccept ? { boxShadow: '0 0 0 3px rgba(37,99,235,0.18)' } : {}) }}>
                    {busy ? 'Please wait...' : expired ? 'Expired' : 'Accept'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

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
  );
}
