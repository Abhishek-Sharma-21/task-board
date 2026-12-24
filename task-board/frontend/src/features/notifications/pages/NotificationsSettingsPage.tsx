import { useEffect, useMemo, useState } from 'react';
import { BellOff, Building2, Lock, PauseCircle, PlayCircle, ShieldCheck, User } from 'lucide-react';
import { NotificationsSettingsSkeleton } from '../../../components/ui/Skeleton';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { OrganizationNotificationSettingsSection } from '../components/OrganizationNotificationSettingsSection';
import { useNotificationsStore } from '../store/notifications.store';
import {
  NOTIFICATION_CATEGORIES,
  WEEKDAYS,
  type NotificationCategory,
  type Weekday,
} from '../types/notification.types';

const FALLBACK_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Australia/Sydney',
];

/** Personal Notification Preferences & Do Not Disturb page available to every member. */
export function NotificationsSettingsPage() {
  const memberships = useOrganizationStore((s) => s.memberships);
  const selectedOrganizationId = useOrganizationStore((s) => s.selectedOrganizationId);
  const [orgId, setOrgId] = useState<string>(selectedOrganizationId ?? '');

  const {
    preferences,
    preferencesLoading,
    savingPreferences,
    fetchPersonalPreferences,
    updatePersonalPreferences,
    pauseNotifications,
  } = useNotificationsStore();

  const [localPrefs, setLocalPrefs] = useState<
    Partial<Record<NotificationCategory, { inApp: boolean; email: boolean }>>
  >({});
  const [dndEnabled, setDndEnabled] = useState(false);
  const [dndStartTime, setDndStartTime] = useState('22:00');
  const [dndEndTime, setDndEndTime] = useState('08:00');
  const [dndTimezone, setDndTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [dndDays, setDndDays] = useState<Weekday[]>([...WEEKDAYS]);
  const [dndDisableEmail, setDndDisableEmail] = useState(true);

  const timezones = useMemo(() => {
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return Array.from(new Set([localTz, ...FALLBACK_TIMEZONES]));
  }, []);

  useEffect(() => {
    const targetOrg = orgId || memberships[0]?.organization.id || null;
    void fetchPersonalPreferences(targetOrg);
  }, [orgId, memberships, fetchPersonalPreferences]);

  useEffect(() => {
    if (!preferences) return;
    const synced: Partial<Record<NotificationCategory, { inApp: boolean; email: boolean }>> = {};
    for (const meta of NOTIFICATION_CATEGORIES) {
      const eff = preferences.effectivePreferences[meta.key];
      synced[meta.key] = {
        inApp: eff?.inApp ?? meta.defaultInApp,
        email: eff?.email ?? meta.defaultEmail,
      };
    }
    setLocalPrefs(synced);
    setDndEnabled(preferences.dnd.enabled);
    setDndStartTime(preferences.dnd.startTime);
    setDndEndTime(preferences.dnd.endTime);
    setDndTimezone(
      preferences.dnd.timezone === 'UTC'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        : preferences.dnd.timezone,
    );
    setDndDays(preferences.dnd.days?.length ? preferences.dnd.days : [...WEEKDAYS]);
    setDndDisableEmail(preferences.dnd.disableEmail);
  }, [preferences]);

  const activeOrgId = orgId || preferences?.organizationId || memberships[0]?.organization.id || null;
  const activeOrgMembership =
    memberships.find((m) => m.organization.id === activeOrgId) ?? memberships[0] ?? null;
  const canManageActiveOrg =
    activeOrgMembership?.role === 'Owner' || activeOrgMembership?.role === 'Admin';

  function toggleChannel(category: NotificationCategory, channel: 'inApp' | 'email') {
    const eff = preferences?.effectivePreferences[category];
    if (eff?.disabledByOrg) return;
    if (channel === 'inApp' && eff?.mandatoryInApp) return;
    if (channel === 'email' && eff?.mandatoryEmail) return;

    setLocalPrefs((prev) => {
      const current = prev[category] ?? { inApp: true, email: false };
      return {
        ...prev,
        [category]: {
          ...current,
          [channel]: !current[channel],
        },
      };
    });
  }

  function toggleDay(day: Weekday) {
    setDndDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await updatePersonalPreferences(
      {
        preferences: localPrefs,
        dndEnabled,
        dndStartTime,
        dndEndTime,
        dndTimezone,
        dndDays,
        dndDisableEmail,
      },
      activeOrgId,
    );
  }

  const pausedUntil = preferences?.dnd.pausedUntil
    ? new Date(preferences.dnd.pausedUntil)
    : null;
  const isPausedNow = Boolean(pausedUntil && pausedUntil.getTime() > Date.now());

  return (
    <div className="notification-settings-page" style={{ padding: 24, maxWidth: 1320, display: 'grid', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="crumb" style={{ textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>
            Management
          </div>
          <h1 className="title">Notifications</h1>
          <div className="muted" style={{ marginTop: 4 }}>
            Central notification control for your Personal preferences and Organization-wide rules.
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
        className="notification-settings-grid"
      >
        {/* Grid 1: Personal Notifications */}
          <section aria-label="Personal notifications" className="notification-settings-column" style={{ display: 'grid', gap: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 14px',
              background: '#fff',
              border: '1px solid #E7E5DF',
              borderRadius: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, color: '#1B1D2A' }}>
              <User size={16} color="#4F46E5" />
              Personal Notifications
            </div>
            <span className="pill">Preferences &amp; DND</span>
          </div>

          {preferencesLoading && !preferences ? <NotificationsSettingsSkeleton /> : (
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 20 }}>
          {/* Notification Preferences Matrix */}
          <section className="panel" style={{ display: 'grid', gap: 16 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, color: '#1B1D2A' }}>
                Notification preferences
              </h2>
              <p className="muted" style={{ margin: '4px 0 0' }}>
                Configure which events trigger live Ably in-app notifications and email alerts. Mandatory organization rules remain locked.
              </p>
            </div>

            <div className="notification-table-wrap" style={{ overflowX: 'auto' }}>
              <table className="notification-preferences-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #E7E5DF', color: '#6A6E85', fontSize: 12, textAlign: 'left' }}>
                    <th style={{ padding: '10px 8px' }}>Notification</th>
                    <th style={{ padding: '10px 8px', textAlign: 'center', width: 130 }}>In-app</th>
                    <th style={{ padding: '10px 8px', textAlign: 'center', width: 130 }}>Email</th>
                  </tr>
                </thead>
                <tbody>
                  {NOTIFICATION_CATEGORIES.map((meta) => {
                    const eff = preferences?.effectivePreferences[meta.key];
                    const value = localPrefs[meta.key] ?? {
                      inApp: meta.defaultInApp,
                      email: meta.defaultEmail,
                    };
                    return (
                      <tr key={meta.key} style={{ borderBottom: '1px solid #F3F2EE' }}>
                        <td style={{ padding: '12px 8px' }}>
                          <div style={{ fontWeight: 600, color: '#1B1D2A' }}>{meta.label}</div>
                          <div style={{ fontSize: 12, color: '#6A6E85' }}>{meta.description}</div>
                        </td>
                        <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                          <button
                            type="button"
                            aria-label={`${meta.label} In-app`}
                            aria-pressed={value.inApp}
                            disabled={Boolean(eff?.mandatoryInApp || eff?.disabledByOrg)}
                            onClick={() => toggleChannel(meta.key, 'inApp')}
                            className={`chip ${value.inApp ? 'on' : ''}`}
                            style={{
                              minHeight: 32,
                              padding: '4px 12px',
                              fontSize: 12,
                              opacity: eff?.mandatoryInApp || eff?.disabledByOrg ? 0.7 : 1,
                            }}
                          >
                            {eff?.mandatoryInApp && <Lock size={11} />}
                            {value.inApp ? 'On' : 'Off'}
                          </button>
                        </td>
                        <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                          <button
                            type="button"
                            aria-label={`${meta.label} Email`}
                            aria-pressed={value.email}
                            disabled={Boolean(eff?.mandatoryEmail || eff?.disabledByOrg)}
                            onClick={() => toggleChannel(meta.key, 'email')}
                            className={`chip ${value.email ? 'on' : ''}`}
                            style={{
                              minHeight: 32,
                              padding: '4px 12px',
                              fontSize: 12,
                              opacity: eff?.mandatoryEmail || eff?.disabledByOrg ? 0.7 : 1,
                            }}
                          >
                            {eff?.mandatoryEmail && <Lock size={11} />}
                            {value.email ? 'On' : 'Off'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Do Not Disturb (DND) Card */}
          <section className="panel notification-dnd-panel" style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BellOff size={18} color="#4F46E5" />
                <div>
                  <h2 style={{ margin: 0, fontSize: 18, color: '#1B1D2A' }}>Do Not Disturb</h2>
                  <div className="muted">Quiet schedule and temporary notification pauses</div>
                </div>
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={dndEnabled}
                  onChange={(e) => setDndEnabled(e.target.checked)}
                />
                Enable DND
              </label>
            </div>

            {isPausedNow && pausedUntil && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: '#FEF3C7',
                  border: '1px solid #FDE68A',
                  color: '#92400E',
                  fontSize: 13,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  Notifications are temporarily paused until{' '}
                  <strong>{pausedUntil.toLocaleString()}</strong>.
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void pauseNotifications('resume', activeOrgId)}
                  style={{ minHeight: 32, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <PlayCircle size={14} /> Resume now
                </button>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              <label className="field" style={{ marginBottom: 0 }}>
                <span>Start time</span>
                <input
                  type="time"
                  aria-label="Start time"
                  value={dndStartTime}
                  onChange={(e) => setDndStartTime(e.target.value)}
                />
              </label>

              <label className="field" style={{ marginBottom: 0 }}>
                <span>End time</span>
                <input
                  type="time"
                  aria-label="End time"
                  value={dndEndTime}
                  onChange={(e) => setDndEndTime(e.target.value)}
                />
              </label>

              <label className="field" style={{ marginBottom: 0 }}>
                <span>Timezone</span>
                <select
                  aria-label="Timezone"
                  value={dndTimezone}
                  onChange={(e) => setDndTimezone(e.target.value)}
                >
                  {timezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>Repeat on</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {WEEKDAYS.map((day) => {
                  const active = dndDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDay(day)}
                      className={`chip ${active ? 'on' : ''}`}
                      style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>
                Pause notifications temporarily
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={savingPreferences}
                  onClick={() => void pauseNotifications('1h', activeOrgId)}
                  style={{ minHeight: 36, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <PauseCircle size={14} /> Pause 1 hour
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={savingPreferences}
                  onClick={() => void pauseNotifications('4h', activeOrgId)}
                  style={{ minHeight: 36, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <PauseCircle size={14} /> Pause 4 hours
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={savingPreferences}
                  onClick={() => void pauseNotifications('tomorrow', activeOrgId)}
                  style={{ minHeight: 36, padding: '0 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <PauseCircle size={14} /> Until tomorrow
                </button>
              </div>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#1B1D2A', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={dndDisableEmail}
                onChange={(e) => setDndDisableEmail(e.target.checked)}
              />
              Disable email notifications during DND
            </label>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 10,
                background: '#F6F5F2',
                fontSize: 12,
                color: '#4A4E63',
              }}
            >
              <ShieldCheck size={15} color="#4F46E5" />
              <span>
                Non-urgent notifications are held quietly during DND. Security alerts and critical account notifications remain active.
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="btn-primary"
                disabled={savingPreferences}
                style={{ opacity: savingPreferences ? 0.7 : 1 }}
              >
                {savingPreferences ? 'Saving…' : 'Save notification settings'}
              </button>
            </div>
          </section>
        </form>
      )}
        </section>

        {/* Grid 2: Organization Notifications */}
        <section
          aria-label="Organization notifications"
          aria-disabled={!activeOrgMembership}
          className="notification-settings-column"
          style={{
            display: 'grid',
            gap: 16,
            opacity: !activeOrgMembership ? 0.55 : 1,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              padding: '10px 14px',
              background: '#fff',
              border: '1px solid #E7E5DF',
              borderRadius: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, color: '#1B1D2A' }}>
              <Building2 size={16} color="#4F46E5" />
              Organization Notifications
            </div>
            {memberships.length > 0 ? (
              <select
                className="notification-org-select"
                aria-label="Organization policy context"
                value={activeOrgId ?? ''}
                onChange={(e) => setOrgId(e.target.value)}
                style={{
                  border: '1px solid #DDDBD3',
                  borderRadius: 10,
                  padding: '6px 10px',
                  fontSize: 13,
                  background: '#FAF9F7',
                }}
              >
                {memberships.map((m) => (
                  <option key={m.organization.id} value={m.organization.id}>
                    {m.organization.name} ({m.role})
                  </option>
                ))}
              </select>
            ) : (
              <span className="pill">Disabled</span>
            )}
          </div>

          {!activeOrgMembership ? (
            <div className="panel" style={{ display: 'grid', gap: 8, cursor: 'not-allowed' }}>
              <h2 style={{ margin: 0, fontSize: 17, color: '#1B1D2A' }}>
                Organization notifications disabled
              </h2>
              <p className="muted" style={{ margin: 0 }}>
                Create or join an organization to enable organization-wide default notification rules, mandatory policies, and team announcements.
              </p>
            </div>
          ) : canManageActiveOrg ? (
            <OrganizationNotificationSettingsSection
              organizationId={activeOrgMembership.organization.id}
              canManage
            />
          ) : (
            <div className="panel" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 17, color: '#1B1D2A' }}>
                  {activeOrgMembership.organization.name}
                </h2>
                <span className="pill">{activeOrgMembership.role}</span>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                Organization-wide notification defaults, mandatory rules, and team announcements are managed by your organization Owner or Admin. You can customize your own delivery channels and DND schedule in Personal Notifications.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
