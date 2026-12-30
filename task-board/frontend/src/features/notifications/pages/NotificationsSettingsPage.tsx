import { useEffect, useMemo, useState } from 'react';
import { BellOff, Building2, Lock, PauseCircle, PlayCircle, ShieldCheck, User } from 'lucide-react';
import { NotificationsSettingsSkeleton } from '../../../components/ui/Skeleton';
import { Select } from '../../../components/ui/Select';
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
      <div className="tb-dash-hero">
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '4px 11px', marginBottom: 10 }}>
            Management
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, letterSpacing: '-0.03em' }}>
            Notifications
          </h1>
          <div className="muted" style={{ marginTop: 6, fontSize: 14 }}>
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
          <div className="tb-section-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 15, color: '#181A2C' }}>
              <span className="tb-icon-chip" aria-hidden="true">
                <User size={16} />
              </span>
              Personal Notifications
            </div>
            <span className="pill">Preferences &amp; DND</span>
          </div>

          {preferencesLoading && !preferences ? <NotificationsSettingsSkeleton /> : (
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 20 }}>
          {/* Notification Preferences Matrix */}
          <section className="panel" style={{ display: 'grid', gap: 16 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, color: '#181A2C' }}>
                Notification preferences
              </h2>
              <p className="muted" style={{ margin: '4px 0 0' }}>
                Configure which events trigger live Ably in-app notifications and email alerts. Mandatory organization rules remain locked.
              </p>
            </div>

            <div className="notification-table-wrap" style={{ overflowX: 'auto' }}>
              <table className="notification-preferences-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #E6E2F5', color: '#6C7090', fontSize: 12, textAlign: 'left' }}>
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
                      <tr key={meta.key} style={{ borderBottom: '1px solid #F1EEFF' }}>
                        <td style={{ padding: '12px 8px' }}>
                          <div style={{ fontWeight: 600, color: '#181A2C' }}>{meta.label}</div>
                          <div style={{ fontSize: 12, color: '#6C7090' }}>{meta.description}</div>
                        </td>
                        <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={value.inApp}
                            aria-label={`${meta.label} In-app`}
                            disabled={Boolean(eff?.mandatoryInApp || eff?.disabledByOrg)}
                            onClick={() => toggleChannel(meta.key, 'inApp')}
                            className={`tb-switch${value.inApp ? ' is-on' : ''}`}
                          >
                            <span className="tb-switch-thumb">
                              {eff?.mandatoryInApp && <Lock size={10} />}
                            </span>
                          </button>
                        </td>
                        <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={value.email}
                            aria-label={`${meta.label} Email`}
                            disabled={Boolean(eff?.mandatoryEmail || eff?.disabledByOrg)}
                            onClick={() => toggleChannel(meta.key, 'email')}
                            className={`tb-switch${value.email ? ' is-on' : ''}`}
                          >
                            <span className="tb-switch-thumb">
                              {eff?.mandatoryEmail && <Lock size={10} />}
                            </span>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <span className="tb-icon-chip" aria-hidden="true">
                  <BellOff size={17} />
                </span>
                <div>
                  <h2 style={{ margin: 0, fontSize: 18, color: '#181A2C' }}>Do Not Disturb</h2>
                  <div className="muted">Quiet schedule and temporary notification pauses</div>
                </div>
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 600, fontSize: 13.5, color: '#181A2C' }}>
                <span>Enable DND</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={dndEnabled}
                  aria-label="Enable DND"
                  onClick={() => setDndEnabled((v) => !v)}
                  className={`tb-switch${dndEnabled ? ' is-on' : ''}`}
                >
                  <span className="tb-switch-thumb" />
                </button>
              </div>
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
                <Select
                  aria-label="Timezone"
                  value={dndTimezone}
                  onChange={setDndTimezone}
                  fullWidth
                  options={timezones.map((tz) => ({ value: tz, label: tz }))}
                />
              </label>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4E6C' }}>Repeat on</span>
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
              <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4E6C' }}>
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

            <div className="tb-flag-card">
              <span>Disable email notifications during DND</span>
              <button
                type="button"
                role="switch"
                aria-checked={dndDisableEmail}
                aria-label="Disable email notifications during DND"
                onClick={() => setDndDisableEmail((v) => !v)}
                className={`tb-switch${dndDisableEmail ? ' is-on' : ''}`}
              >
                <span className="tb-switch-thumb" />
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 10,
                background: '#F6F5FC',
                fontSize: 12,
                color: '#4A4E6C',
              }}
            >
              <ShieldCheck size={15} color="#5E4AE8" />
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
          <div className="tb-section-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 15, color: '#181A2C' }}>
              <span className="tb-icon-chip" aria-hidden="true">
                <Building2 size={16} />
              </span>
              Organization Notifications
            </div>
            {memberships.length > 0 ? (
              <Select
                className="notification-org-select"
                aria-label="Organization policy context"
                value={activeOrgId ?? ''}
                onChange={setOrgId}
                variant="soft"
                size="sm"
                menuMinWidth={200}
                options={memberships.map((m) => ({
                  value: m.organization.id,
                  label: `${m.organization.name} (${m.role})`,
                }))}
              />
            ) : (
              <span className="pill">Disabled</span>
            )}
          </div>

          {!activeOrgMembership ? (
            <div className="panel" style={{ display: 'grid', gap: 8, cursor: 'not-allowed' }}>
              <h2 style={{ margin: 0, fontSize: 17, color: '#181A2C' }}>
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
                <h2 style={{ margin: 0, fontSize: 17, color: '#181A2C' }}>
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
