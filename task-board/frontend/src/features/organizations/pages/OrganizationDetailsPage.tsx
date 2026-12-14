import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { OrganizationDetailsSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/store/auth.store';
import { OrganizationProjectsSection } from '../../projects/components/OrganizationProjectsSection';
import { organizationApi } from '../api/organization.api';
import { OrganizationMembers } from '../components/OrganizationMembers';
import { OrganizationNotificationSettingsSection } from '../../notifications/components/OrganizationNotificationSettingsSection';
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
    <div style={{ padding: 24, maxWidth: 920, display: 'grid', gap: 20 }}>
      <button
        className="btn-ghost"
        onClick={() => navigate('/board')}
        style={{ width: 'fit-content', minHeight: 36, padding: '0 12px' }}
      >
        ← Back
      </button>

      <div style={{ background: '#fff', border: '1px solid #E7E5E0', borderRadius: 16, padding: 24, display: 'grid', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 13, color: '#6A6E85', marginBottom: 4 }}>
              {org.workspaceType === 'PERSONAL' ? 'Personal Workspace' : 'Organization'}
            </div>
            <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.2, color: '#1B1D2A' }}>{org.name}</h1>
          </div>
          {isOwner && !editing && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-ghost" onClick={() => { clearError(); setName(org.name); setDescription(org.description ?? ''); setEditing(true); }} style={{ minHeight: 38, padding: '0 14px' }}>
                Edit
              </button>
              {org.workspaceType !== 'PERSONAL' && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  style={{ minHeight: 38, padding: '0 14px', borderRadius: 10, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', cursor: deleting ? 'not-allowed' : 'pointer', opacity: deleting ? 0.7 : 1 }}
                >
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              )}
            </div>
          )}
        </div>

        {!editing ? (
          <div style={{ display: 'grid', gap: 16 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#4A4E63', marginBottom: 4 }}>Description</div>
              <div style={{ color: '#1B1D2A', lineHeight: 1.5 }}>{org.description || 'No description'}</div>
            </div>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 14, color: '#4A4E63' }}>
              <div><span style={{ fontWeight: 600 }}>Your role:</span> {org.role}</div>
              <div><span style={{ fontWeight: 600 }}>Created:</span> {`${new Date(org.createdAt).getDate()}/${new Date(org.createdAt).getMonth() + 1}/${new Date(org.createdAt).getFullYear()}`}</div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleUpdate} style={{ display: 'grid', gap: 14 }}>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={100}
                style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
              />
            </label>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Description</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                rows={4}
                style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, resize: 'vertical' }}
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
        <div id="org-members" style={{ background: '#fff', border: '1px solid #E7E5E0', borderRadius: 16, padding: 24 }}>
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

      {org.workspaceType !== 'PERSONAL' && (
        <div id="org-settings">
          <OrganizationNotificationSettingsSection organizationId={org.id} canManage={canManage} />
        </div>
      )}
    </div>
  );
}
