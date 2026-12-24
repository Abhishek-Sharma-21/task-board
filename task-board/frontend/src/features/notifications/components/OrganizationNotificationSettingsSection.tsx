import { useEffect, useState } from 'react';
import { Lock, Megaphone, Shield } from 'lucide-react';
import { OrgNotificationSettingsSkeleton } from '../../../components/ui/Skeleton';
import { useNotificationsStore } from '../store/notifications.store';
import {
  NOTIFICATION_CATEGORIES,
  type CategoryPreferencesMap,
  type NotificationCategory,
} from '../types/notification.types';

interface OrganizationNotificationSettingsSectionProps {
  organizationId: string;
  canManage: boolean;
}

/** Organization-wide notification policy section visible strictly to Owner and Admin. */
export function OrganizationNotificationSettingsSection({
  organizationId,
  canManage,
}: OrganizationNotificationSettingsSectionProps) {
  const {
    orgSettings,
    orgSettingsLoading,
    savingOrgSettings,
    fetchOrganizationSettings,
    updateOrganizationSettings,
    sendAnnouncement,
  } = useNotificationsStore();

  const [emailEnabled, setEmailEnabled] = useState(true);
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [taskEnabled, setTaskEnabled] = useState(true);
  const [dueDateEnabled, setDueDateEnabled] = useState(true);
  const [dueDateHours, setDueDateHours] = useState(24);
  const [announcementEnabled, setAnnouncementEnabled] = useState(true);
  const [defaultPrefs, setDefaultPrefs] = useState<CategoryPreferencesMap | null>(null);
  const [mandatoryRules, setMandatoryRules] = useState<CategoryPreferencesMap | null>(null);

  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');

  useEffect(() => {
    if (!canManage) return;
    void fetchOrganizationSettings(organizationId);
  }, [organizationId, canManage, fetchOrganizationSettings]);

  useEffect(() => {
    if (!orgSettings || orgSettings.organizationId !== organizationId) return;
    setEmailEnabled(orgSettings.emailNotificationsEnabled);
    setInAppEnabled(orgSettings.inAppNotificationsEnabled);
    setTaskEnabled(orgSettings.taskNotificationsEnabled);
    setDueDateEnabled(orgSettings.dueDateRemindersEnabled);
    setDueDateHours(orgSettings.dueDateReminderHoursBefore);
    setAnnouncementEnabled(orgSettings.announcementNotificationsEnabled);
    setDefaultPrefs(orgSettings.defaultPreferences);
    setMandatoryRules(orgSettings.mandatoryRules);
  }, [orgSettings, organizationId]);

  if (!canManage) {
    return null;
  }

  function toggleCategoryFlag(
    kind: 'default' | 'mandatory',
    category: NotificationCategory,
    channel: 'inApp' | 'email',
  ) {
    const setter = kind === 'default' ? setDefaultPrefs : setMandatoryRules;
    setter((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [category]: {
          ...prev[category],
          [channel]: !prev[category][channel],
        },
      };
    });
  }

  async function handleSaveOrgSettings(e: React.FormEvent) {
    e.preventDefault();
    await updateOrganizationSettings(organizationId, {
      emailNotificationsEnabled: emailEnabled,
      inAppNotificationsEnabled: inAppEnabled,
      taskNotificationsEnabled: taskEnabled,
      dueDateRemindersEnabled: dueDateEnabled,
      dueDateReminderHoursBefore: dueDateHours,
      announcementNotificationsEnabled: announcementEnabled,
      defaultPreferences: defaultPrefs ?? undefined,
      mandatoryRules: mandatoryRules ?? undefined,
    });
  }

  async function handleAnnouncementSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!announcementTitle.trim() || !announcementBody.trim()) return;
    const sent = await sendAnnouncement(organizationId, {
      title: announcementTitle.trim(),
      message: announcementBody.trim(),
    });
    if (sent) {
      setAnnouncementTitle('');
      setAnnouncementBody('');
    }
  }

  return (
    <section className="panel organization-notification-settings" style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Shield size={18} color="#4F46E5" />
          <div>
            <h2 style={{ margin: 0, fontSize: 18, color: '#1B1D2A' }}>
              Organization notification settings
            </h2>
            <div className="muted">
              Configure defaults and mandatory organization rules without overriding members’ unrelated personal preferences.
            </div>
          </div>
        </div>
        <span className="pill" style={{ background: '#EEEDFB', color: '#3B36C4' }}>
          Owner / Admin only
        </span>
      </div>

      {orgSettingsLoading && !orgSettings ? <OrgNotificationSettingsSkeleton /> : (
        <form onSubmit={handleSaveOrgSettings} style={{ display: 'grid', gap: 16 }}>
          <div className="organization-notification-flags" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input type="checkbox" checked={inAppEnabled} onChange={(e) => setInAppEnabled(e.target.checked)} />
              In-app notifications enabled
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input type="checkbox" checked={emailEnabled} onChange={(e) => setEmailEnabled(e.target.checked)} />
              Email notifications enabled
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input type="checkbox" checked={taskEnabled} onChange={(e) => setTaskEnabled(e.target.checked)} />
              Task notifications enabled
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input type="checkbox" checked={dueDateEnabled} onChange={(e) => setDueDateEnabled(e.target.checked)} />
              Due date reminders enabled
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input type="checkbox" checked={announcementEnabled} onChange={(e) => setAnnouncementEnabled(e.target.checked)} />
              Announcement notifications enabled
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#4A4E63' }}>
              Reminder lead hours:
              <input
                type="number"
                min={1}
                max={168}
                value={dueDateHours}
                onChange={(e) => setDueDateHours(Math.max(1, Number(e.target.value) || 24))}
                style={{ width: 72, border: '1px solid #DDDBD3', borderRadius: 8, padding: '4px 8px' }}
              />
            </label>
          </div>

          {defaultPrefs && mandatoryRules && (
            <div className="notification-table-wrap" style={{ overflowX: 'auto' }}>
              <table className="organization-notification-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #E7E5DF', color: '#6A6E85', fontSize: 12, textAlign: 'left' }}>
                    <th style={{ padding: '8px 6px' }}>Category</th>
                    <th style={{ padding: '8px 6px', textAlign: 'center' }}>Default In-app</th>
                    <th style={{ padding: '8px 6px', textAlign: 'center' }}>Default Email</th>
                    <th style={{ padding: '8px 6px', textAlign: 'center' }}>Enforce In-app</th>
                    <th style={{ padding: '8px 6px', textAlign: 'center' }}>Enforce Email</th>
                  </tr>
                </thead>
                <tbody>
                  {NOTIFICATION_CATEGORIES.map((meta) => {
                    const def = defaultPrefs[meta.key];
                    const man = mandatoryRules[meta.key];
                    return (
                      <tr key={meta.key} style={{ borderBottom: '1px solid #F3F2EE' }}>
                        <td style={{ padding: '10px 6px', fontWeight: 600, color: '#1B1D2A' }}>
                          {meta.label}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            aria-label={`${meta.label} default In-app`}
                            checked={Boolean(def?.inApp)}
                            onChange={() => toggleCategoryFlag('default', meta.key, 'inApp')}
                          />
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            aria-label={`${meta.label} default Email`}
                            checked={Boolean(def?.email)}
                            onChange={() => toggleCategoryFlag('default', meta.key, 'email')}
                          />
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center' }}>
                          <button
                            type="button"
                            aria-label={`${meta.label} enforce In-app`}
                            onClick={() => toggleCategoryFlag('mandatory', meta.key, 'inApp')}
                            className={`chip ${man?.inApp ? 'on' : ''}`}
                            style={{ minHeight: 28, padding: '2px 10px', fontSize: 11 }}
                          >
                            {man?.inApp && <Lock size={10} />}
                            {man?.inApp ? 'Mandatory' : 'Optional'}
                          </button>
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center' }}>
                          <button
                            type="button"
                            aria-label={`${meta.label} enforce Email`}
                            onClick={() => toggleCategoryFlag('mandatory', meta.key, 'email')}
                            className={`chip ${man?.email ? 'on' : ''}`}
                            style={{ minHeight: 28, padding: '2px 10px', fontSize: 11 }}
                          >
                            {man?.email && <Lock size={10} />}
                            {man?.email ? 'Mandatory' : 'Optional'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn-primary" disabled={savingOrgSettings}>
              {savingOrgSettings ? 'Saving…' : 'Save organization rules'}
            </button>
          </div>
        </form>
      )}

      {/* Broadcast Organization Announcement */}
      <form
        onSubmit={handleAnnouncementSubmit}
        style={{
          paddingTop: 16,
          borderTop: '1px solid #E7E5DF',
          display: 'grid',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14, color: '#1B1D2A' }}>
          <Megaphone size={15} color="#4F46E5" /> Broadcast organization announcement
        </div>
        <div className="notification-announcement-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr) auto', gap: 10, alignItems: 'center' }}>
          <input
            value={announcementTitle}
            onChange={(e) => setAnnouncementTitle(e.target.value)}
            placeholder="Announcement title"
            maxLength={160}
            style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '9px 12px', fontSize: 13 }}
          />
          <input
            value={announcementBody}
            onChange={(e) => setAnnouncementBody(e.target.value)}
            placeholder="Message to all organization members…"
            maxLength={500}
            style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '9px 12px', fontSize: 13 }}
          />
          <button
            type="submit"
            className="btn-ghost"
            disabled={savingOrgSettings || !announcementTitle.trim() || !announcementBody.trim()}
            style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}
          >
            Send announcement
          </button>
        </div>
      </form>
    </section>
  );
}
