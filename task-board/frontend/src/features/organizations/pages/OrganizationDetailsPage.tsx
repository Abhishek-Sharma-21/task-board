import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { OrganizationDetailsSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/store/auth.store';
import { OrganizationProjectsSection } from '../../projects/components/OrganizationProjectsSection';
import { organizationApi } from '../api/organization.api';
import { OrganizationMembers } from '../components/OrganizationMembers';
import { useOrganizationStore } from '../store/organization.store';
import type { OrganizationDetails } from '../types/organization.types';

export function OrganizationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const token = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const { updateOrganization, deleteOrganization, updating, deleting, error, clearError, fetchOrganizations } = useOrganizationStore();

  const [org, setOrg] = useState<OrganizationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  async function loadOrganization(organizationId: string) {
    const data = await organizationApi.getById(organizationId, token);
    setOrg(data);
    setName(data.name);
    setDescription(data.description ?? '');
  }

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    clearError();
    void (async () => {
      try {
        const data = await organizationApi.getById(id, token);
        if (cancelled) return;
        setOrg(data);
        setName(data.name);
        setDescription(data.description ?? '');
      } catch (err) {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load organization');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, token, clearError]);

  async function refreshAfterMembershipChange() {
    if (!id) return;
    await fetchOrganizations({ limit: 100, sortBy: 'createdAt', sortOrder: 'DESC' });
    try {
      await loadOrganization(id);
    } catch {
      navigate('/board', { replace: true });
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !org) return;
    const trimmedName = name.trim();
    if (!trimmedName) return;
    clearError();
    try {
      await updateOrganization(id, { name: trimmedName, description: description.trim() });
      setOrg((prev) => (prev ? { ...prev, name: trimmedName, description: description.trim() || null } : prev));
      setEditing(false);
    } catch {
      // store handles error
    }
  }

  async function handleDelete() {
    if (!id || !org) return;
    if (!window.confirm('Delete this organization? This cannot be undone.')) return;
    clearError();
    try {
      await deleteOrganization(id);
      navigate('/board', { replace: true });
    } catch {
      // store handles error
    }
  }

  useEffect(() => {
    if (loading || !org || !sectionParam) return;
    const targetId =
      sectionParam === 'members'
        ? 'org-members'
        : sectionParam === 'settings'
          ? 'org-settings'
          : null;
    if (!targetId) return;
    const el = document.getElementById(targetId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, org, sectionParam]);

  if (loading) {
    return <OrganizationDetailsSkeleton />;
  }

  if (loadError || !org) {
    return (
      <div style={{ padding: 24, display: 'grid', gap: 12 }}>
        <div style={{ color: '#B91C1C' }}>{loadError ?? 'Organization not found'}</div>
        <button className="btn-ghost" onClick={() => navigate('/board')} style={{ width: 'fit-content', minHeight: 38, padding: '0 14px' }}>
          Back to board
        </button>
      </div>
    );
  }

  const isOwner = org.role === 'Owner';
  const canManage = org.role === 'Owner' || org.role === 'Admin';

  return (
    <div style={{ maxWidth: 1240, width: '100%', display: 'grid', gap: 18 }}>
      <button
        className="btn-ghost"
        onClick={() => navigate('/board')}
        style={{ width: 'fit-content', minHeight: 36, padding: '0 14px', fontSize: 13 }}
      >
        ← Back to overview
      </button>

      <div className="tb-dash-hero" style={{ padding: '20px 24px', alignItems: 'flex-start', flexDirection: 'column', gap: 16 }}>
        <div style={{ width: '100%', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <span
              style={{
                width: 48,
                height: 48,
                flex: 'none',
                borderRadius: 15,
                background: 'linear-gradient(145deg, #8B7BFF 0%, #5B46E8 100%)',
                color: '#FFFFFF',
                fontSize: 18,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 10px 22px rgba(91, 70, 232, 0.3), inset 0 2px 3px rgba(255,255,255,0.4)',
              }}
              aria-hidden="true"
            >
              {org.name.slice(0, 2).toUpperCase()}
            </span>
            <div style={{ minWidth: 0 }}>
              <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 6 }}>
                {org.workspaceType === 'PERSONAL' ? 'Personal Workspace' : 'Organization'}
              </span>
              <h1 className="title" style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em' }}>
                {org.name}
              </h1>
            </div>
          </div>
          {isOwner && !editing && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn-ghost"
                onClick={() => { clearError(); setName(org.name); setDescription(org.description ?? ''); setEditing(true); }}
                style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}
              >
                Edit
              </button>
              {org.workspaceType !== 'PERSONAL' && (
                <button
                  type="button"
                  className="tb-btn-danger-soft"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  style={{ minHeight: 38, padding: '0 14px', opacity: deleting ? 0.7 : 1, cursor: deleting ? 'not-allowed' : 'pointer' }}
                >
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              )}
            </div>
          )}
        </div>

        {!editing ? (
          <div style={{ width: '100%', display: 'grid', gap: 10 }}>
            <div style={{ color: '#4A4E6C', fontSize: 14, lineHeight: 1.5 }}>
              {org.description || 'No description'}
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
              <span className="pill">Role: {org.role}</span>
              <span className="pill" style={{ background: '#FFFFFF', color: '#4A4E6C' }}>
                Created {`${new Date(org.createdAt).getDate()}/${new Date(org.createdAt).getMonth() + 1}/${new Date(org.createdAt).getFullYear()}`}
              </span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleUpdate} style={{ width: '100%', display: 'grid', gap: 14 }}>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#181A2C' }}>Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={100}
                className="tb-control"
              />
            </label>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#181A2C' }}>Description</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                rows={3}
                className="tb-control"
                style={{ resize: 'vertical' }}
              />
            </label>
            {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-ghost" onClick={() => { clearError(); setEditing(false); }} disabled={updating} style={{ minHeight: 38, padding: '0 14px' }}>
                Cancel
              </button>
              <button className="btn-primary" type="submit" disabled={updating} style={{ minHeight: 38, padding: '0 14px', opacity: updating ? 0.7 : 1 }}>
                {updating ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        )}

        {!editing && error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
      </div>

      {org.workspaceType !== 'PERSONAL' && (
        <div id="org-members" className="panel" style={{ padding: '22px 24px' }}>
          <OrganizationMembers
            organizationId={org.id}
            canManage={canManage}
            isOwner={isOwner}
            currentUserId={user?.id ?? ''}
            onLeft={() => void refreshAfterMembershipChange()}
          />
        </div>
      )}

      <OrganizationProjectsSection organizationId={org.id} canManage={canManage} workspaceType={org.workspaceType} />
    </div>
  );
}
