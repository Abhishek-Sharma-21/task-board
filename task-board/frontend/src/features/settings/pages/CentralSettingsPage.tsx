import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Building2, Settings, User, Users } from 'lucide-react';
import { SettingsPageSkeleton } from '../../../components/ui/Skeleton';
import { Select } from '../../../components/ui/Select';
import { useAuthStore } from '../../auth/store/auth.store';
import { useOrganizationStore } from '../../organizations/store/organization.store';

export function CentralSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const {
    personalWorkspace,
    memberships,
    selectedOrganizationId,
    loading,
    updating,
    error,
    fetchWorkspaces,
    updateOrganization,
    setSelectedOrganizationId,
    clearError,
  } = useOrganizationStore();

  const activeMembership =
    memberships.find((m) => m.organization.id === selectedOrganizationId) ?? memberships[0] ?? null;

  const [personalName, setPersonalName] = useState('');
  const [personalDesc, setPersonalDesc] = useState('');
  const [personalSaved, setPersonalSaved] = useState(false);

  const [orgName, setOrgName] = useState('');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgSaved, setOrgSaved] = useState(false);

  useEffect(() => {
    if (!personalWorkspace && !loading) {
      void fetchWorkspaces();
    }
  }, [personalWorkspace, loading, fetchWorkspaces]);

  useEffect(() => {
    if (personalWorkspace) {
      setPersonalName(personalWorkspace.name);
      setPersonalDesc(personalWorkspace.description ?? '');
    }
  }, [personalWorkspace]);

  useEffect(() => {
    if (activeMembership) {
      setOrgName(activeMembership.organization.name);
      setOrgDesc(activeMembership.organization.description ?? '');
      setOrgSaved(false);
    }
  }, [activeMembership]);

  if (!personalWorkspace && loading) {
    return <SettingsPageSkeleton variant="central" />;
  }

  const isOrgOwner = activeMembership?.role === 'Owner';

  async function handleSavePersonal(e: React.FormEvent) {
    e.preventDefault();
    if (!personalWorkspace || personalName.trim().length < 2) return;
    clearError();
    setPersonalSaved(false);
    try {
      await updateOrganization(personalWorkspace.id, {
        name: personalName.trim(),
        description: personalDesc.trim(),
      });
      setPersonalSaved(true);
    } catch {
      // handled by store
    }
  }

  async function handleSaveOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMembership || !isOrgOwner || orgName.trim().length < 2) return;
    clearError();
    setOrgSaved(false);
    try {
      await updateOrganization(activeMembership.organization.id, {
        name: orgName.trim(),
        description: orgDesc.trim(),
      });
      setOrgSaved(true);
    } catch {
      // handled by store
    }
  }

  return (
    <div className="central-settings-page" style={{ padding: 24, maxWidth: 1320, display: 'grid', gap: 20 }}>
      <div className="tb-dash-hero">
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '4px 11px', marginBottom: 10 }}>
            Management
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, letterSpacing: '-0.03em', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Settings size={24} color="#5E4AE8" />
            Settings
          </h1>
          <div className="muted" style={{ marginTop: 6, fontSize: 14 }}>
            Central hub to manage your Personal workspace and Organization settings.
          </div>
        </div>
      </div>

      {error && (
        <div
          style={{
            color: '#B91C1C',
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: 12,
            padding: '10px 14px',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
        className="central-settings-grid"
      >
        {/* Grid 1: Personal Settings */}
        <section aria-label="Personal settings" className="panel" style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 17, color: '#181A2C' }}>
              <span className="tb-icon-chip" aria-hidden="true">
                <User size={16} />
              </span>
              Personal Settings
            </div>
            <span className="pill">Private</span>
          </div>

          {user && (
            <div style={{ padding: 13, borderRadius: 14, background: 'linear-gradient(135deg, #F8F7FF 0%, #F1EEFF 100%)', border: '1px solid rgba(110,92,238,0.12)', display: 'grid', gap: 3, fontSize: 13 }}>
              <div style={{ fontWeight: 700, color: '#181A2C' }}>{user.name}</div>
              <div style={{ color: '#6C7090' }}>{user.email}</div>
            </div>
          )}

          {personalWorkspace ? (
            <form onSubmit={handleSavePersonal} style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Personal workspace name</span>
                <input
                  value={personalName}
                  onChange={(e) => setPersonalName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                  className="tb-control"
                />
              </label>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Description</span>
                <textarea
                  value={personalDesc}
                  onChange={(e) => setPersonalDesc(e.target.value)}
                  maxLength={500}
                  rows={3}
                  className="tb-control"
                  style={{ resize: 'vertical' }}
                />
              </label>
              {personalSaved && <div style={{ color: '#166534', fontSize: 13 }}>Personal settings saved.</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Link
                  to="/settings/notifications"
                  className="chip"
                  style={{ textDecoration: 'none', fontWeight: 600, color: '#4D38D6' }}
                >
                  <Bell size={14} />
                  Notifications &amp; DND
                </Link>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={updating || personalName.trim().length < 2}
                  style={{ minHeight: 38, padding: '0 16px', opacity: updating ? 0.7 : 1 }}
                >
                  {updating ? 'Saving...' : 'Save personal settings'}
                </button>
              </div>
            </form>
          ) : (
            <div className="muted">Personal workspace is loading...</div>
          )}
        </section>

        {/* Grid 2: Organization Settings */}
        <section aria-label="Organization settings" className="panel" style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 17, color: '#181A2C' }}>
              <span className="tb-icon-chip" aria-hidden="true">
                <Building2 size={16} />
              </span>
              Organization Settings
            </div>
            {memberships.length > 0 && (
              <Select
                aria-label="Select organization settings"
                value={activeMembership?.organization.id ?? ''}
                onChange={(val) => setSelectedOrganizationId(val)}
                variant="soft"
                size="sm"
                menuMinWidth={200}
                options={memberships.map((m) => ({
                  value: m.organization.id,
                  label: `${m.organization.name} (${m.role})`,
                }))}
              />
            )}
          </div>

          {!activeMembership ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="muted">
                You are not a member of any organization yet. Join via Invitations or create one from the sidebar.
              </div>
              <div>
                <Link to="/invitations" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                  View Invitations
                </Link>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: '#F6F5FC', fontSize: 13 }}>
                <span style={{ fontWeight: 600, color: '#181A2C' }}>Your role in {activeMembership.organization.name}</span>
                <span className="pill">{activeMembership.role}</span>
              </div>

              {isOrgOwner ? (
                <form onSubmit={handleSaveOrg} style={{ display: 'grid', gap: 12 }}>
                  <label style={{ display: 'grid', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Organization name</span>
                    <input
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      required
                      minLength={2}
                      maxLength={100}
                      className="tb-control"
                    />
                  </label>
                  <label style={{ display: 'grid', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#181A2C' }}>Description</span>
                    <textarea
                      value={orgDesc}
                      onChange={(e) => setOrgDesc(e.target.value)}
                      maxLength={500}
                      rows={3}
                      className="tb-control"
                      style={{ resize: 'vertical' }}
                    />
                  </label>
                  {orgSaved && <div style={{ color: '#166534', fontSize: 13 }}>Organization settings saved.</div>}
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={updating || orgName.trim().length < 2}
                      style={{ minHeight: 38, padding: '0 16px', opacity: updating ? 0.7 : 1 }}
                    >
                      {updating ? 'Saving...' : 'Save organization settings'}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ fontSize: 13, color: '#6C7090' }}>
                  Only the organization Owner can edit organization name or description.
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid #E6E2F5' }}>
                <Link
                  to={`/organizations/${activeMembership.organization.id}?section=members`}
                  className="chip"
                  style={{ textDecoration: 'none' }}
                >
                  <Users size={14} />
                  Manage Members
                </Link>
                <Link
                  to="/settings/notifications"
                  className="chip"
                  style={{ textDecoration: 'none' }}
                >
                  <Bell size={14} />
                  Notification Policy
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
