import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Megaphone } from 'lucide-react-native';
import { notificationsApi } from '../api/endpoints';
import { InputField, PrimaryButton, ScreenHeader } from '../components/Common';
import { runSwr } from '../lib/swr-cache';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type {
  ChannelPreference,
  NotificationCategory,
  NotificationWeekday,
  OrganizationNotificationSettings,
  PersonalNotificationPreferences,
} from '../types/models';
import { NOTIFICATION_CATEGORIES, NOTIFICATION_WEEKDAYS } from '../types/models';
import type { AppStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AppStackParamList, 'NotificationSettings'>;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function notify(title: string, message: string): void {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  } catch {
    return 'UTC';
  }
}

function initialChannelPrefs(
  prefs: PersonalNotificationPreferences | null,
): Record<NotificationCategory, ChannelPreference> {
  const result = {} as Record<NotificationCategory, ChannelPreference>;
  for (const meta of NOTIFICATION_CATEGORIES) {
    const eff = prefs?.effectivePreferences[meta.key];
    result[meta.key] = {
      inApp: eff?.inApp ?? meta.defaultInApp,
      email: eff?.email ?? meta.defaultEmail,
    };
  }
  return result;
}

export function NotificationSettingsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const preferences = useWorkspaceStore((s) => s.preferences);
  const personalWorkspace = useWorkspaceStore((s) => s.personalWorkspace);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const organizations = useWorkspaceStore((s) => s.organizations);
  const updatePreferences = useWorkspaceStore((s) => s.updatePreferences);
  const pauseNotifications = useWorkspaceStore((s) => s.pauseNotifications);
  const dueDateRemindersEnabled = useWorkspaceStore((s) => s.dueDateRemindersEnabled);
  const setDueDateRemindersEnabled = useWorkspaceStore((s) => s.setDueDateRemindersEnabled);

  const activeOrgId =
    activeWorkspaceId && activeWorkspaceId !== personalWorkspace?.id
      ? activeWorkspaceId
      : undefined;
  const activeOrgRole = organizations.find(
    (m) => m.organization.id === activeOrgId,
  )?.role;
  const canManageOrg = Boolean(activeOrgId && (activeOrgRole === 'Owner' || activeOrgRole === 'Admin'));

  const [localPrefs, setLocalPrefs] = useState<Record<NotificationCategory, ChannelPreference>>(
    () => initialChannelPrefs(preferences),
  );
  const [dndEnabled, setDndEnabled] = useState(preferences?.dnd.enabled ?? false);
  const [dndStartTime, setDndStartTime] = useState(preferences?.dnd.startTime ?? '22:00');
  const [dndEndTime, setDndEndTime] = useState(preferences?.dnd.endTime ?? '08:00');
  const [dndDays, setDndDays] = useState<NotificationWeekday[]>(
    () => preferences?.dnd.days ?? [...NOTIFICATION_WEEKDAYS],
  );
  const [disableEmail, setDisableEmail] = useState(preferences?.dnd.disableEmail ?? true);
  const [saving, setSaving] = useState(false);
  const [savingReminder, setSavingReminder] = useState(false);
  const [loadingPrefs, setLoadingPrefs] = useState(!preferences);
  const dirtyRef = useRef(false);

  // Organization settings (Owner/Admin only)
  const [orgSettings, setOrgSettings] = useState<OrganizationNotificationSettings | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(false);
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgDefaults, setOrgDefaults] = useState<Record<NotificationCategory, ChannelPreference> | null>(null);
  const [orgMandatory, setOrgMandatory] = useState<Record<NotificationCategory, ChannelPreference> | null>(null);
  const [leadHours, setLeadHours] = useState('24');
  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceMessage, setAnnounceMessage] = useState('');
  const [announcing, setAnnouncing] = useState(false);
  const orgDirtyRef = useRef(false);

  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const seedFromPreferences = useCallback((prefs: PersonalNotificationPreferences | null) => {
    if (!prefs) return;
    setLocalPrefs(initialChannelPrefs(prefs));
    setDndEnabled(prefs.dnd.enabled);
    setDndStartTime(prefs.dnd.startTime);
    setDndEndTime(prefs.dnd.endTime);
    setDndDays(prefs.dnd.days);
    setDisableEmail(prefs.dnd.disableEmail);
  }, []);

  // Keep local form in sync with store refreshes unless the user has edits.
  useEffect(() => {
    if (!dirtyRef.current) {
      seedFromPreferences(preferences);
    }
  }, [preferences, seedFromPreferences]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      runSwr<PersonalNotificationPreferences>(
        `notification-preferences:${activeOrgId ?? 'personal'}`,
        () => notificationsApi.getPreferences(activeOrgId),
        {
          isCancelled: () => cancelled,
          onData: (data) => useWorkspaceStore.setState({ preferences: data }),
          onLoadingChange: (value) => setLoadingPrefs(value),
          onError: () => undefined,
        },
      );
      if (canManageOrg && activeOrgId) {
        runSwr<OrganizationNotificationSettings>(
          `org-notification-settings:${activeOrgId}`,
          () => notificationsApi.getOrganizationSettings(activeOrgId),
          {
            isCancelled: () => cancelled,
            onData: (data) => {
              setOrgSettings(data);
              if (!orgDirtyRef.current) {
                setOrgDefaults(data.defaultPreferences);
                setOrgMandatory(data.mandatoryRules);
                setLeadHours(String(data.dueDateReminderHoursBefore));
              }
            },
            onLoadingChange: (value) => setLoadingOrg(value),
            onError: () => undefined,
          },
        );
      }
      return () => {
        cancelled = true;
      };
    }, [activeOrgId, canManageOrg]),
  );

  const pausedUntilDate = preferences?.dnd.pausedUntil
    ? new Date(preferences.dnd.pausedUntil)
    : null;
  const isPausedNow = Boolean(
    pausedUntilDate && nowTs > 0 && pausedUntilDate.getTime() > nowTs,
  );

  const toggleChannel = (category: NotificationCategory, channel: 'inApp' | 'email') => {
    const eff = preferences?.effectivePreferences[category];
    if (eff?.disabledByOrg) return;
    if (channel === 'inApp' && eff?.mandatoryInApp) return;
    if (channel === 'email' && eff?.mandatoryEmail) return;
    dirtyRef.current = true;
    setLocalPrefs((prev) => ({
      ...prev,
      [category]: { ...prev[category], [channel]: !prev[category][channel] },
    }));
  };

  const toggleDay = (day: NotificationWeekday) => {
    dirtyRef.current = true;
    setDndDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleSavePersonal = async () => {
    if (!TIME_PATTERN.test(dndStartTime.trim()) || !TIME_PATTERN.test(dndEndTime.trim())) {
      notify('Invalid time', 'Start and end times must use HH:mm (24-hour) format, e.g. 22:00.');
      return;
    }
    setSaving(true);
    const ok = await updatePreferences({
      preferences: localPrefs,
      dndEnabled,
      dndStartTime: dndStartTime.trim(),
      dndEndTime: dndEndTime.trim(),
      dndTimezone: deviceTimezone(),
      dndDays,
      dndDisableEmail: disableEmail,
    });
    setSaving(false);
    if (ok) {
      dirtyRef.current = false;
      notify('Notification settings', 'Your preferences have been saved.');
    } else {
      notify('Could not save', 'Your notification preferences could not be saved. Please try again.');
    }
  };

  const toggleDueDateReminders = async (enabled: boolean) => {
    setSavingReminder(true);
    try {
      if (enabled && Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('task-reminders', {
          name: 'Task due-date reminders',
          importance: AndroidImportance.DEFAULT,
        });
      }
      if (enabled) {
        const permission = await Notifications.requestPermissionsAsync();
        if (permission.status !== 'granted') {
          notify('Notifications disabled', 'Allow notifications in your device settings to receive task reminders.');
          return;
        }
      }
      await setDueDateRemindersEnabled(enabled);
    } catch (error) {
      notify(
        'Could not update reminders',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSavingReminder(false);
    }
  };

  const handlePause = async (preset: '1h' | '4h' | 'tomorrow' | 'resume') => {
    const ok = await pauseNotifications(preset);
    if (!ok) {
      notify('Could not update pause', 'The pause setting could not be updated. Please try again.');
    }
  };

  const toggleOrgMap = (
    setter: React.Dispatch<React.SetStateAction<Record<NotificationCategory, ChannelPreference> | null>>,
    category: NotificationCategory,
    channel: 'inApp' | 'email',
  ) => {
    orgDirtyRef.current = true;
    setter((prev) =>
      prev ? { ...prev, [category]: { ...prev[category], [channel]: !prev[category][channel] } } : prev,
    );
  };

  const handleSaveOrg = async () => {
    if (!activeOrgId || !orgSettings || !orgDefaults || !orgMandatory) return;
    const hours = Number.parseInt(leadHours, 10);
    if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
      notify('Invalid lead time', 'Reminder lead time must be between 1 and 168 hours.');
      return;
    }
    setSavingOrg(true);
    try {
      const updated = await notificationsApi.updateOrganizationSettings(activeOrgId, {
        emailNotificationsEnabled: orgSettings.emailNotificationsEnabled,
        inAppNotificationsEnabled: orgSettings.inAppNotificationsEnabled,
        taskNotificationsEnabled: orgSettings.taskNotificationsEnabled,
        dueDateRemindersEnabled: orgSettings.dueDateRemindersEnabled,
        dueDateReminderHoursBefore: hours,
        announcementNotificationsEnabled: orgSettings.announcementNotificationsEnabled,
        defaultPreferences: orgDefaults,
        mandatoryRules: orgMandatory,
      });
      setOrgSettings(updated);
      orgDirtyRef.current = false;
      notify('Organization settings', 'Organization notification settings have been saved.');
    } catch {
      notify('Could not save', 'Organization notification settings could not be saved. Please try again.');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleSendAnnouncement = async () => {
    if (!activeOrgId) return;
    if (!announceTitle.trim() || !announceMessage.trim()) {
      notify('Announcement incomplete', 'Add a title and a message before sending.');
      return;
    }
    setAnnouncing(true);
    try {
      await notificationsApi.sendAnnouncement(activeOrgId, {
        title: announceTitle.trim(),
        message: announceMessage.trim(),
        category: 'ORG_ANNOUNCEMENT',
      });
      setAnnounceTitle('');
      setAnnounceMessage('');
      notify('Announcement sent', 'Your announcement was sent to organization members.');
    } catch {
      notify('Could not send', 'The announcement could not be sent. Please try again.');
    } finally {
      setAnnouncing(false);
    }
  };

  if (loadingPrefs && !preferences) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <ScreenHeader title="Notifications" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader title="Notifications" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>
          Choose which events notify you in-app and by email, and set your quiet hours.
        </Text>

        <Text style={styles.sectionTitle}>Event notifications</Text>
        <View style={styles.card}>
          {NOTIFICATION_CATEGORIES.map((meta, idx) => {
            const eff = preferences?.effectivePreferences[meta.key];
            const value = localPrefs[meta.key];
            const inAppLocked = Boolean(eff?.disabledByOrg || eff?.mandatoryInApp);
            const emailLocked = Boolean(eff?.disabledByOrg || eff?.mandatoryEmail);
            return (
              <View key={meta.key} style={[styles.categoryBlock, idx > 0 && styles.dividerTop]}>
                <Text style={styles.categoryLabel}>{meta.label}</Text>
                <Text style={styles.categoryDesc}>{meta.description}</Text>
                {eff?.disabledByOrg ? (
                  <Text style={styles.lockNote}>Disabled by your organization</Text>
                ) : eff?.mandatoryInApp || eff?.mandatoryEmail ? (
                  <Text style={styles.lockNote}>Some channels are required by your organization</Text>
                ) : null}
                <View style={styles.channelRow}>
                  <View style={styles.channelCell}>
                    <Text style={styles.channelLabel}>In-app</Text>
                    <Switch
                      accessibilityLabel={`In-app notifications for ${meta.label}`}
                      value={value.inApp}
                      disabled={inAppLocked}
                      onValueChange={() => toggleChannel(meta.key, 'inApp')}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                  <View style={styles.channelCell}>
                    <Text style={styles.channelLabel}>Email</Text>
                    <Switch
                      accessibilityLabel={`Email notifications for ${meta.label}`}
                      value={value.email}
                      disabled={emailLocked}
                      onValueChange={() => toggleChannel(meta.key, 'email')}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Task reminders</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.rowLabel}>Remind me before tasks are due</Text>
              <Text style={styles.categoryDesc}>
                Get a local notification at 9:00 AM the day before a task is due.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Remind me one day before task due dates"
              value={dueDateRemindersEnabled}
              disabled={savingReminder || Platform.OS === 'web'}
              onValueChange={(enabled) => void toggleDueDateReminders(enabled)}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
          {Platform.OS === 'web' ? (
            <Text style={styles.lockNote}>Device reminders are available in the iOS and Android apps.</Text>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>Do Not Disturb schedule</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Quiet hours</Text>
            <Switch
              accessibilityLabel="Enable quiet hours"
              value={dndEnabled}
              onValueChange={(val) => {
                dirtyRef.current = true;
                setDndEnabled(val);
              }}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View style={styles.dividerTop}>
            <View style={styles.timeRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Start (HH:mm)</Text>
                <InputField
                  value={dndStartTime}
                  onChangeText={(v) => {
                    dirtyRef.current = true;
                    setDndStartTime(v);
                  }}
                  placeholder="22:00"
                  maxLength={5}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>End (HH:mm)</Text>
                <InputField
                  value={dndEndTime}
                  onChangeText={(v) => {
                    dirtyRef.current = true;
                    setDndEndTime(v);
                  }}
                  placeholder="08:00"
                  maxLength={5}
                />
              </View>
            </View>
            <Text style={styles.fieldLabel}>Active on</Text>
            <View style={styles.dayRow}>
              {NOTIFICATION_WEEKDAYS.map((day) => {
                const active = dndDays.includes(day);
                return (
                  <TouchableOpacity
                    key={day}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Quiet hours on ${day}`}
                    accessibilityState={{ checked: active }}
                    style={[styles.dayChip, active && styles.dayChipActive]}
                    onPress={() => toggleDay(day)}
                  >
                    <Text style={[styles.dayChipText, active && styles.dayChipTextActive]}>{day}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.metaText}>Timezone: {preferences?.dnd.timezone ?? deviceTimezone()}</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Disable email during quiet hours</Text>
              <Switch
                accessibilityLabel="Disable email during quiet hours"
                value={disableEmail}
                onValueChange={(val) => {
                  dirtyRef.current = true;
                  setDisableEmail(val);
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
            {preferences?.dnd.activeNow ? (
              <Text style={[styles.metaText, styles.activeNow]}>Quiet hours are active now</Text>
            ) : null}
          </View>
        </View>

        <Text style={styles.sectionTitle}>Pause notifications</Text>
        <View style={styles.card}>
          {isPausedNow && pausedUntilDate ? (
            <>
              <Text style={styles.pauseNote}>
                Paused until {pausedUntilDate.toLocaleString()}
              </Text>
              <TouchableOpacity style={styles.pauseBtn} onPress={() => void handlePause('resume')}>
                <Text style={styles.pauseBtnText}>Resume now</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.dayRow}>
              {(
                [
                  ['1h', '1 hour'],
                  ['4h', '4 hours'],
                  ['tomorrow', 'Until tomorrow'],
                ] as const
              ).map(([preset, label]) => (
                <TouchableOpacity
                  key={preset}
                  style={styles.pauseChip}
                  onPress={() => void handlePause(preset)}
                >
                  <Text style={styles.pauseChipText}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <PrimaryButton
          label="Save preferences"
          loading={saving}
          disabled={saving}
          onPress={() => void handleSavePersonal()}
          style={{ marginTop: 18 }}
        />

        {canManageOrg && activeOrgId ? (
          <>
            <Text style={styles.sectionTitle}>Organization rules</Text>
            {loadingOrg && !orgSettings ? (
              <View style={[styles.card, styles.center]}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : orgSettings ? (
              <View style={styles.card}>
                {(
                  [
                    ['emailNotificationsEnabled', 'Email notifications'],
                    ['inAppNotificationsEnabled', 'In-app notifications'],
                    ['taskNotificationsEnabled', 'Task notifications'],
                    ['dueDateRemindersEnabled', 'Due-date reminders'],
                    ['announcementNotificationsEnabled', 'Announcements'],
                  ] as const
                ).map(([key, label]) => (
                  <View key={key} style={styles.row}>
                    <Text style={styles.rowLabel}>{label}</Text>
                    <Switch
                      accessibilityLabel={`Organization rule: ${label}`}
                      value={orgSettings[key]}
                      onValueChange={(val) => {
                        orgDirtyRef.current = true;
                        setOrgSettings((prev) => (prev ? { ...prev, [key]: val } : prev));
                      }}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ))}
                <View style={styles.dividerTop}>
                  <Text style={styles.fieldLabel}>Due-date reminder lead time (hours, 1–168)</Text>
                  <InputField
                    value={leadHours}
                    onChangeText={(v) => {
                      orgDirtyRef.current = true;
                      setLeadHours(v);
                    }}
                    placeholder="24"
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                </View>
                {(orgDefaults || orgMandatory) && (
                  <>
                    <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Default channels for members</Text>
                    {NOTIFICATION_CATEGORIES.map((meta) => (
                      <View key={`def-${meta.key}`} style={styles.orgMatrixRow}>
                        <Text style={styles.orgMatrixLabel}>{meta.label}</Text>
                        <View style={styles.channelRowInline}>
                          <Text style={styles.channelLabel}>In-app</Text>
                          <Switch
                            accessibilityLabel={`Default in-app notification for ${meta.label}`}
                            value={orgDefaults?.[meta.key]?.inApp ?? meta.defaultInApp}
                            onValueChange={() => toggleOrgMap(setOrgDefaults, meta.key, 'inApp')}
                            trackColor={{ false: colors.border, true: colors.primary }}
                            thumbColor="#FFFFFF"
                          />
                          <Text style={styles.channelLabel}>Email</Text>
                          <Switch
                            accessibilityLabel={`Default email notification for ${meta.label}`}
                            value={orgDefaults?.[meta.key]?.email ?? meta.defaultEmail}
                            onValueChange={() => toggleOrgMap(setOrgDefaults, meta.key, 'email')}
                            trackColor={{ false: colors.border, true: colors.primary }}
                            thumbColor="#FFFFFF"
                          />
                        </View>
                      </View>
                    ))}
                    <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Mandatory channels (cannot be turned off)</Text>
                    {NOTIFICATION_CATEGORIES.map((meta) => (
                      <View key={`man-${meta.key}`} style={styles.orgMatrixRow}>
                        <Text style={styles.orgMatrixLabel}>{meta.label}</Text>
                        <View style={styles.channelRowInline}>
                          <Text style={styles.channelLabel}>In-app</Text>
                          <Switch
                            accessibilityLabel={`Required in-app notification for ${meta.label}`}
                            value={orgMandatory?.[meta.key]?.inApp ?? false}
                            onValueChange={() => toggleOrgMap(setOrgMandatory, meta.key, 'inApp')}
                            trackColor={{ false: colors.border, true: colors.primary }}
                            thumbColor="#FFFFFF"
                          />
                          <Text style={styles.channelLabel}>Email</Text>
                          <Switch
                            accessibilityLabel={`Required email notification for ${meta.label}`}
                            value={orgMandatory?.[meta.key]?.email ?? false}
                            onValueChange={() => toggleOrgMap(setOrgMandatory, meta.key, 'email')}
                            trackColor={{ false: colors.border, true: colors.primary }}
                            thumbColor="#FFFFFF"
                          />
                        </View>
                      </View>
                    ))}
                  </>
                )}
                <PrimaryButton
                  label="Save organization rules"
                  loading={savingOrg}
                  disabled={savingOrg}
                  onPress={() => void handleSaveOrg()}
                  style={{ marginTop: 16 }}
                />
              </View>
            ) : null}

            <Text style={styles.sectionTitle}>Send announcement</Text>
            <View style={styles.card}>
              <View style={styles.rowLabelWithIcon}>
                <Megaphone size={16} color={colors.primary} />
                <Text style={styles.rowLabel}>Broadcast to organization members</Text>
              </View>
              <InputField
                value={announceTitle}
                onChangeText={setAnnounceTitle}
                placeholder="Announcement title"
                maxLength={160}
                containerStyle={{ marginTop: 10 }}
              />
              <View style={{ marginTop: 10 }}>
                <TextInput
                  value={announceMessage}
                  onChangeText={setAnnounceMessage}
                  placeholder="Write your announcement…"
                  placeholderTextColor="#9AA0B5"
                  maxLength={2000}
                  multiline
                  style={styles.messageInput}
                />
              </View>
              <PrimaryButton
                label="Send announcement"
                loading={announcing}
                disabled={announcing}
                onPress={() => void handleSendAnnouncement()}
                style={{ marginTop: 12 }}
              />
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  scrollBody: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 36,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
  },
  intro: {
    fontSize: 13,
    lineHeight: 18,
    color: c.textSecondary,
  },
  sectionTitle: {
    marginTop: 20,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '700',
    color: c.textSecondary,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    paddingVertical: 6,
    ...CARD_SHADOW,
  },
  categoryBlock: {
    paddingVertical: 12,
  },
  dividerTop: {
    borderTopWidth: 1,
    borderTopColor: c.borderSoft,
    paddingTop: 12,
    marginTop: 4,
  },
  categoryLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: c.text,
  },
  categoryDesc: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    color: c.textSecondary,
  },
  lockNote: {
    marginTop: 6,
    fontSize: 12,
    color: c.warning,
  },
  channelRow: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 8,
  },
  channelCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  channelLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: c.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: c.text,
  },
  rowLabelWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
  },
  timeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: c.textSecondary,
    marginBottom: 6,
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 8,
  },
  dayChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  dayChipActive: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  dayChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.textSecondary,
  },
  dayChipTextActive: {
    color: '#FFFFFF',
  },
  metaText: {
    fontSize: 12,
    color: c.textSecondary,
    paddingVertical: 6,
  },
  activeNow: {
    color: c.primary,
    fontWeight: '600',
  },
  pauseNote: {
    fontSize: 14,
    color: c.text,
    paddingVertical: 10,
  },
  pauseBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: c.primary,
    marginBottom: 12,
  },
  pauseBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  pauseChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  pauseChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.text,
  },
  orgMatrixRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: c.borderSoft,
  },
  orgMatrixLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: c.text,
    marginBottom: 6,
  },
  channelRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  messageInput: {
    minHeight: 84,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: c.text,
    backgroundColor: c.surface,
    textAlignVertical: 'top',
  },
  });
}
