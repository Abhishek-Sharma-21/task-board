import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

/**
 * Mobile skeletons mirroring the web app's `frontend/src/components/ui/Skeleton.tsx`
 * variants, adapted to the mobile layouts (single-column lists, 2x2 stats,
 * 2-week calendar strip — mobile has no sidebar/kanban board UI).
 *
 * No new dependencies: the shimmer pulse uses RN core `Animated` (opacity
 * 0.45 <-> 1 over ~1.4s, matching web's `tb-shimmer 1.4s`), one looping value
 * per mounted skeleton root, disabled when the OS reduce-motion setting is on.
 * Colors derive from the cool mobile tokens (surfaceMuted base, border muted),
 * not web's warm CSS gradient.
 */

const PulseContext = createContext<Animated.Value | null>(null);

function SkeletonPulse({
  label,
  style,
  children,
}: {
  label: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const [pulse] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    let cancelled = false;
    let animation: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduceMotion) => {
        if (cancelled || reduceMotion) return;
        pulse.setValue(0.45);
        animation = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
          ]),
        );
        animation.start();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      animation?.stop();
    };
  }, [pulse]);

  return (
    <PulseContext.Provider value={pulse}>
      <View accessible={false} accessibilityLabel={label} style={style}>
        {children}
      </View>
    </PulseContext.Provider>
  );
}

interface SkeletonProps {
  width?: DimensionValue;
  height?: number | DimensionValue;
  borderRadius?: number;
  muted?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Single pulsing bone. Must be rendered inside a skeleton variant root
 *  (which provides the shared pulse); outside one it renders statically. */
export function Skeleton({
  width = '100%',
  height = 14,
  borderRadius = RADIUS.sm,
  muted = false,
  style,
}: SkeletonProps) {
  const { colors } = useTheme();
  const pulse = useContext(PulseContext);
  const boneStyle: StyleProp<ViewStyle> = {
    width,
    height,
    borderRadius,
    backgroundColor: muted ? colors.border : colors.surfaceMuted,
    flexShrink: 0,
  };
  if (!pulse) {
    return <View style={[boneStyle, style]} />;
  }
  return <Animated.View style={[boneStyle, { opacity: pulse }, style]} />;
}

/** Multi-line text skeleton with a slightly shorter trailing line. */
export function SkeletonText({
  lines = 2,
  lineHeight = 13,
  gap = 8,
  lastLineWidth = '64%',
}: {
  lines?: number;
  lineHeight?: number;
  gap?: number;
  lastLineWidth?: DimensionValue;
}) {
  return (
    <View style={{ gap }}>
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          height={lineHeight}
          width={idx === lines - 1 && lines > 1 ? lastLineWidth : '100%'}
        />
      ))}
    </View>
  );
}

/** Circular bone mirroring AvatarCircle sizes (24/30/34/40/42/80). */
export function SkeletonCircle({ size = 40 }: { size?: number }) {
  return <Skeleton width={size} height={size} borderRadius={size / 2} />;
}

/** Task row matching Home/ProjectDetails/Calendar task cards:
 *  radio circle 22 + title/meta bars + chevron. */
export function TaskRowSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.card, styles.taskRow]}>
      <SkeletonCircle size={22} />
      <View style={{ flex: 1, gap: 6 }}>
        <Skeleton width="55%" height={14} borderRadius={6} />
        <Skeleton width="38%" height={12} borderRadius={6} />
      </View>
      <Skeleton width={16} height={16} borderRadius={4} muted />
    </View>
  );
}

export function TasksListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <View style={{ gap: 10 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <TaskRowSkeleton key={idx} />
      ))}
    </View>
  );
}

/** App-bootstrap skeleton replacing the !hydrated spinner in App.tsx:
 *  centered brand block + bottom full-width button bar on white. */
export function AppBootstrapSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading workspace" style={styles.bootstrapRoot}>
      <View style={styles.bootstrapCenter}>
        <Skeleton width={64} height={64} borderRadius={18} />
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Skeleton width={180} height={28} borderRadius={8} />
          <Skeleton width={240} height={14} borderRadius={7} muted />
        </View>
      </View>
      <View style={styles.bootstrapButtonWrap}>
        <Skeleton height={52} borderRadius={RADIUS.md} />
      </View>
    </SkeletonPulse>
  );
}

/** HomeScreen skeleton: top bar, greeting, 2x2 stat cards, CTA, task rows. */
export function HomeSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading home" style={styles.screenPad}>
      <View style={styles.homeTopBar}>
        <SkeletonCircle size={34} />
        <View style={styles.rowGap8}>
          <SkeletonCircle size={34} />
          <SkeletonCircle size={34} />
        </View>
      </View>
      <View style={{ gap: 8, marginTop: 18 }}>
        <Skeleton width={170} height={26} borderRadius={8} />
        <Skeleton width={240} height={14} borderRadius={7} />
      </View>
      <View style={styles.statsGrid}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <View key={idx} style={[styles.card, styles.statCard]}>
            <Skeleton width={32} height={32} borderRadius={9} muted />
            <View style={{ gap: 6 }}>
              <Skeleton width={52} height={22} borderRadius={7} />
              <Skeleton width={70} height={12} borderRadius={6} />
            </View>
          </View>
        ))}
      </View>
      <View style={[styles.sectionHeaderRow, { marginTop: 22 }]}>
        <Skeleton width={150} height={18} borderRadius={6} />
        <Skeleton width={70} height={14} borderRadius={6} muted />
      </View>
      <View style={{ marginTop: 12 }}>
        <TasksListSkeleton count={4} />
      </View>
    </SkeletonPulse>
  );
}

/** Alias mirroring the web DashboardSkeleton name. */
export const DashboardSkeleton = HomeSkeleton;

/** ProjectsScreen rows (mobile is a single-column list, not web's card grid):
 *  icon box 48 + title/sub lines + trailing marker. */
export function ProjectListSkeleton({ count = 5 }: { count?: number }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading projects" style={styles.screenPad}>
      <View style={{ gap: 12 }}>
        {Array.from({ length: count }).map((_, idx) => (
          <View key={idx} style={[styles.card, styles.projectRow]}>
            <Skeleton width={48} height={48} borderRadius={14} muted />
            <View style={{ flex: 1, gap: 7 }}>
              <Skeleton width="52%" height={15} borderRadius={6} />
              <Skeleton width="68%" height={12} borderRadius={6} />
            </View>
            <SkeletonCircle size={18} />
          </View>
        ))}
      </View>
    </SkeletonPulse>
  );
}

/** NotificationsScreen rows: icon circle 42 + title/body/time lines + dot. */
export function NotificationsListSkeleton({ count = 5 }: { count?: number }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading notifications" style={styles.screenPad}>
      <View style={{ gap: 12 }}>
        {Array.from({ length: count }).map((_, idx) => (
          <View key={idx} style={[styles.card, styles.notificationRow]}>
            <SkeletonCircle size={42} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton width="46%" height={14} borderRadius={6} />
              <SkeletonText lines={2} lineHeight={12} gap={5} lastLineWidth="72%" />
              <Skeleton width={56} height={11} borderRadius={5} muted />
            </View>
            {idx % 2 === 0 ? <SkeletonCircle size={8} /> : <View style={{ width: 8 }} />}
          </View>
        ))}
      </View>
    </SkeletonPulse>
  );
}

/** Member rows for ProjectDetails (role pill) and AddMember (checkbox). */
export function MembersListSkeleton({
  count = 4,
  trailing = 'pill',
}: {
  count?: number;
  trailing?: 'pill' | 'checkbox';
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={{ gap: 10 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={[styles.card, styles.memberRow]}>
          <SkeletonCircle size={42} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="48%" height={15} borderRadius={6} />
            <Skeleton width="64%" height={12} borderRadius={6} />
          </View>
          {trailing === 'pill' ? (
            <Skeleton width={64} height={26} borderRadius={RADIUS.pill} muted />
          ) : (
            <Skeleton width={22} height={22} borderRadius={6} muted />
          )}
        </View>
      ))}
    </View>
  );
}

/** Chat bubbles matching ProjectChatSection: alternating sides, avatar 30 on
 *  others' messages, composer bar below. Pass `withChrome={false}` when the
 *  host already renders the real status row/composer (ProjectChatSection). */
export function ChatSkeleton({
  count = 4,
  withChrome = true,
}: {
  count?: number;
  withChrome?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading messages" style={{ marginTop: 14 }}>
      {withChrome && (
        <View style={styles.rowGap8}>
          <SkeletonCircle size={7} />
          <Skeleton width={120} height={12} borderRadius={6} />
        </View>
      )}
      <View style={{ gap: 10, marginTop: 14 }}>
        {Array.from({ length: count }).map((_, idx) => {
          const own = idx % 2 === 1;
          return (
            <View
              key={idx}
              style={[styles.chatRow, own ? styles.chatRowOwn : styles.chatRowOther]}
            >
              {!own && <SkeletonCircle size={30} />}
              <View
                style={[
                  styles.chatBubble,
                  own ? styles.chatBubbleOwn : styles.chatBubbleOther,
                  { width: own ? '46%' : '56%' },
                ]}
              >
                {!own && <Skeleton width={84} height={11} borderRadius={5} muted />}
                <Skeleton width="92%" height={13} borderRadius={6} />
                <Skeleton width={own ? '58%' : '70%'} height={13} borderRadius={6} />
                <Skeleton
                  width={52}
                  height={10}
                  borderRadius={5}
                  muted
                  style={{ alignSelf: own ? 'flex-end' : 'flex-start' }}
                />
              </View>
            </View>
          );
        })}
      </View>
      {withChrome && (
        <View style={[styles.card, styles.composerRow]}>
          <View style={{ flex: 1 }}>
            <Skeleton height={38} borderRadius={10} muted />
          </View>
          <SkeletonCircle size={38} />
        </View>
      )}
    </SkeletonPulse>
  );
}

/** ProjectDetailsScreen skeleton: hero tile, centered name/description,
 *  3 metrics, tab bar, then the active tab's content skeleton. */
export function ProjectDetailsSkeleton({ tab = 'tasks' }: { tab?: 'tasks' | 'members' | 'chat' }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading project" style={styles.screenPad}>
      <View style={styles.hero}>
        <Skeleton width={58} height={58} borderRadius={16} muted />
        <Skeleton width={170} height={20} borderRadius={7} />
        <View style={{ alignItems: 'center', gap: 7 }}>
          <Skeleton width={260} height={13} borderRadius={6} />
          <Skeleton width={190} height={13} borderRadius={6} />
        </View>
      </View>
      <View style={styles.metricsRow}>
        {Array.from({ length: 3 }).map((_, idx) => (
          <View key={idx} style={styles.metricCol}>
            <Skeleton width={44} height={20} borderRadius={6} />
            <Skeleton width={60} height={12} borderRadius={6} />
          </View>
        ))}
      </View>
      <View style={styles.tabsRow}>
        {Array.from({ length: 3 }).map((_, idx) => (
          <View key={idx} style={styles.tabSlot}>
            <Skeleton width={56} height={14} borderRadius={6} muted={idx !== 0} />
            {idx === 0 && <Skeleton width={28} height={3} borderRadius={999} style={{ marginTop: 8 }} />}
          </View>
        ))}
      </View>
      <View style={{ marginTop: 16 }}>
        {tab === 'members' ? (
          <MembersListSkeleton count={4} trailing="pill" />
        ) : tab === 'chat' ? (
          <ChatSkeleton count={3} />
        ) : (
          <TasksListSkeleton count={4} />
        )}
      </View>
    </SkeletonPulse>
  );
}

/** CalendarScreen skeleton: mobile 2-week strip card (14 date circles, not
 *  web's 35-cell month grid) + task section rows below. */
export function CalendarSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading calendar" style={styles.screenPad}>
      <View style={[styles.card, styles.calendarCard]}>
        <View style={styles.calendarMonthRow}>
          <SkeletonCircle size={30} />
          <Skeleton width={140} height={16} borderRadius={6} />
          <SkeletonCircle size={30} />
        </View>
        <View style={styles.calendarWeekRow}>
          {Array.from({ length: 7 }).map((_, idx) => (
            <Skeleton key={idx} width={28} height={11} borderRadius={4} muted />
          ))}
        </View>
        {[0, 1].map((row) => (
          <View key={row} style={styles.calendarWeekRow}>
            {Array.from({ length: 7 }).map((_, idx) => (
              <SkeletonCircle key={idx} size={38} />
            ))}
          </View>
        ))}
      </View>
      <View style={[styles.sectionHeaderRow, { marginTop: 20 }]}>
        <Skeleton width={140} height={18} borderRadius={6} />
        <Skeleton width={70} height={14} borderRadius={6} muted />
      </View>
      <View style={{ marginTop: 12 }}>
        <TasksListSkeleton count={3} />
      </View>
    </SkeletonPulse>
  );
}

/** TaskDetailsScreen skeleton: title, priority pill, description lines,
 *  4 meta rows. Shown while workspace loads instead of "Task not found." */
export function TaskDetailsSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading task" style={styles.screenPad}>
      <View style={{ gap: 12 }}>
        <Skeleton width="68%" height={22} borderRadius={7} />
        <Skeleton width={76} height={24} borderRadius={RADIUS.pill} muted />
        <SkeletonText lines={3} lineHeight={14} gap={8} lastLineWidth="48%" />
      </View>
      <View style={[styles.card, styles.metaCard]}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <View key={idx} style={[styles.metaRow, idx > 0 && styles.metaRowDivider]}>
            <View style={styles.rowGap8}>
              <Skeleton width={20} height={20} borderRadius={6} muted />
              <Skeleton width={90} height={14} borderRadius={6} />
            </View>
            <Skeleton width={110} height={14} borderRadius={6} />
          </View>
        ))}
      </View>
    </SkeletonPulse>
  );
}

/** SettingsScreen skeleton: 3 grouped sections with switch/value rows. */
export function SettingsSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const sections: { rows: number; trailingWidth: number }[] = [
    { rows: 3, trailingWidth: 51 },
    { rows: 2, trailingWidth: 76 },
    { rows: 1, trailingWidth: 16 },
  ];
  return (
    <SkeletonPulse label="Loading settings" style={styles.screenPad}>
      {sections.map((section, sectionIdx) => (
        <View key={sectionIdx} style={{ marginTop: sectionIdx === 0 ? 0 : 18 }}>
          <Skeleton width={110} height={13} borderRadius={6} style={{ marginBottom: 8 }} />
          <View style={[styles.card, styles.settingsCard]}>
            {Array.from({ length: section.rows }).map((_, idx) => (
              <View key={idx} style={[styles.settingsRow, idx > 0 && styles.settingsRowDivider]}>
                <Skeleton width="38%" height={15} borderRadius={6} />
                <Skeleton width={section.trailingWidth} height={31} borderRadius={RADIUS.pill} muted />
              </View>
            ))}
          </View>
        </View>
      ))}
    </SkeletonPulse>
  );
}

/** ProfileScreen skeleton: centered avatar 80 + name/email + grouped menu card. */
export function ProfileSkeleton() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label="Loading profile" style={styles.screenPad}>
      <View style={styles.profileHeader}>
        <SkeletonCircle size={80} />
        <Skeleton width={150} height={20} borderRadius={7} />
        <Skeleton width={190} height={13} borderRadius={6} />
      </View>
      <View style={[styles.card, styles.profileCard]}>
        {Array.from({ length: 5 }).map((_, idx) => (
          <View key={idx} style={[styles.profileRow, idx > 0 && styles.profileRowDivider]}>
            <View style={styles.rowGap8}>
              <Skeleton width={20} height={20} borderRadius={6} muted />
              <Skeleton width={120} height={15} borderRadius={6} />
            </View>
            <Skeleton width={16} height={16} borderRadius={4} muted />
          </View>
        ))}
      </View>
    </SkeletonPulse>
  );
}

/** WorkspaceSwitcherModal option rows (icon box 40 + label/sub + check circle). */
export function WorkspaceListSkeleton({ count = 3 }: { count?: number }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={{ gap: 10 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.workspaceRow}>
          <Skeleton width={40} height={40} borderRadius={12} muted />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="52%" height={15} borderRadius={6} />
            <Skeleton width="68%" height={12} borderRadius={6} />
          </View>
          <SkeletonCircle size={22} />
        </View>
      ))}
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      ...CARD_SHADOW,
    },
    screenPad: {
      paddingHorizontal: 18,
    },
    rowGap8: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    bootstrapRoot: {
      flex: 1,
      backgroundColor: c.surface,
    },
    bootstrapCenter: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 22,
    },
    bootstrapButtonWrap: {
      paddingHorizontal: 18,
      paddingBottom: 24,
    },
    homeTopBar: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginTop: 18,
    },
    statCard: {
      width: '48%',
      padding: 14,
      gap: 12,
      marginBottom: 12,
    },
    taskRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 13,
    },
    projectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
    },
    notificationRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      padding: 14,
    },
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    chatRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
    },
    chatRowOwn: {
      justifyContent: 'flex-end',
    },
    chatRowOther: {
      justifyContent: 'flex-start',
    },
    chatBubble: {
      borderRadius: RADIUS.lg,
      paddingHorizontal: 12,
      paddingVertical: 9,
      gap: 7,
    },
    chatBubbleOwn: {
      backgroundColor: c.primarySoft,
    },
    chatBubbleOther: {
      backgroundColor: c.surface,
      ...CARD_SHADOW,
    },
    composerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 6,
      marginTop: 14,
    },
    hero: {
      alignItems: 'center',
      gap: 12,
      paddingTop: 14,
      paddingHorizontal: 14,
    },
    metricsRow: {
      flexDirection: 'row',
      marginTop: 20,
    },
    metricCol: {
      flex: 1,
      alignItems: 'center',
      gap: 6,
    },
    tabsRow: {
      flexDirection: 'row',
      marginTop: 18,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSoft,
      paddingBottom: 10,
    },
    tabSlot: {
      flex: 1,
      alignItems: 'center',
    },
    calendarCard: {
      paddingHorizontal: 12,
      paddingVertical: 14,
      gap: 12,
    },
    calendarMonthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    calendarWeekRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    metaCard: {
      marginTop: 20,
      paddingHorizontal: 16,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
    },
    metaRowDivider: {
      borderTopWidth: 1,
      borderTopColor: c.borderSoft,
    },
    settingsCard: {
      paddingHorizontal: 16,
    },
    settingsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
    },
    settingsRowDivider: {
      borderTopWidth: 1,
      borderTopColor: c.borderSoft,
    },
    profileHeader: {
      alignItems: 'center',
      gap: 12,
      paddingTop: 22,
      marginBottom: 22,
    },
    profileCard: {
      borderRadius: RADIUS.xl,
      paddingHorizontal: 16,
    },
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 15,
    },
    profileRowDivider: {
      borderTopWidth: 1,
      borderTopColor: c.borderSoft,
    },
    workspaceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
  });
}
