import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Settings } from 'lucide-react';
import { SettingsPageSkeleton } from '../../../components/ui/Skeleton';
import { useOrganizationStore } from '../store/organization.store';

export function PersonalSettingsPage() {
  const {
    personalWorkspace,
    loading,
    updating,
    error,
    fetchWorkspaces,
    updateOrganization,
    clearError,
  } = useOrganizationStore();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!personalWorkspace && !loading) {
      void fetchWorkspaces();
    }
  }, [personalWorkspace, loading, fetchWorkspaces]);

  useEffect(() => {
    if (personalWorkspace) {
      setName(personalWorkspace.name);
      setDescription(personalWorkspace.description ?? '');
    }
  }, [personalWorkspace]);

  if (!personalWorkspace && loading) {
    return <SettingsPageSkeleton variant="personal" />;
  }

  if (!personalWorkspace) {
    return (
      <div className="personal-settings-page" style={{ display: 'grid', gap: 20, maxWidth: 720 }}>
        <div
          style={{
            background: '#fff',
            border: '1px solid #E7E5DF',
            borderRadius: 16,
            padding: 24,
            color: '#6A6E85',
            fontSize: 14,
          }}
        >
          Personal workspace unavailable. Please refresh the page to try again.
        </div>
      </div>
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!personalWorkspace) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    clearError();
    setSaved(false);
    try {
      await updateOrganization(personalWorkspace.id, {
        name: trimmed,
        description: description.trim(),
      });
      setSaved(true);
    } catch {
      // store handles error toast and error state
    }
  }

  return (
    <div className="personal-settings-page" style={{ display: 'grid', gap: 20, maxWidth: 720 }}>
      <div>
        <div className="crumb" style={{ textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>
          Personal Area
        </div>
        <h1 className="title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Settings size={24} color="#4F46E5" />
          Personal Settings
        </h1>
        <div className="muted" style={{ marginTop: 4 }}>
          Manage your private My Space workspace details and personal notification preferences.
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="personal-settings-form"
        style={{
          background: '#fff',
          border: '1px solid #E7E5DF',
          borderRadius: 16,
          padding: 24,
          display: 'grid',
          gap: 14,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>My Space Details</h2>
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Workspace name</span>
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
            rows={3}
            style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, resize: 'vertical' }}
          />
        </label>
        {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
        {saved && <div style={{ color: '#166534', fontSize: 13 }}>Personal workspace updated.</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            className="btn-primary"
            disabled={updating || name.trim().length < 2}
            style={{ minHeight: 40, padding: '0 16px', opacity: updating ? 0.7 : 1 }}
          >
            {updating ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>

      <div
        style={{
          background: '#fff',
          border: '1px solid #E7E5DF',
          borderRadius: 16,
          padding: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, color: '#1B1D2A' }}>
            Notification Preferences &amp; Do Not Disturb
          </div>
          <div style={{ fontSize: 13, color: '#6A6E85', marginTop: 2 }}>
            Control your in-app alerts, email notifications, and DND schedule.
          </div>
        </div>
        <Link
          to="/settings/notifications"
          className="chip"
          style={{ textDecoration: 'none', fontWeight: 600, color: '#3B36C4' }}
        >
          <Bell size={14} />
          Configure Notifications
        </Link>
      </div>
    </div>
  );
}
