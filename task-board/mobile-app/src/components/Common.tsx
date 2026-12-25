import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { ArrowLeft, WifiOff } from 'lucide-react-native';
import { CARD_SHADOW, COLORS, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { ProjectStatus, TaskPriority } from '../types/models';

export function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = ['#4F46E5', '#0D9488', '#2563EB', '#D97706', '#E11D48', '#1D4ED8'];

export function AvatarCircle({
  name,
  seed,
  size = 38,
}: {
  name: string;
  seed?: string;
  size?: number;
}) {
  const key = seed || name || 'u';
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const bg = AVATAR_TONES[hash % AVATAR_TONES.length];

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          color: '#FFFFFF',
          fontWeight: '700',
          fontSize: Math.round(size * 0.37),
        }}
      >
        {getInitials(name)}
      </Text>
    </View>
  );
}

export function getPriorityMeta(priority: TaskPriority): {
  label: string;
  dotColor: string;
  bg: string;
  text: string;
} {
  switch (priority) {
    case 'Urgent':
    case 'High':
      return {
        label: priority === 'Urgent' ? 'Urgent' : 'High',
        dotColor: COLORS.danger,
        bg: COLORS.dangerSoft,
        text: COLORS.danger,
      };
    case 'Medium':
      return {
        label: 'Medium',
        dotColor: COLORS.warning,
        bg: COLORS.warningSoft,
        text: COLORS.warning,
      };
    case 'Low':
    default:
      return {
        label: 'Low',
        dotColor: COLORS.success,
        bg: COLORS.successSoft,
        text: COLORS.success,
      };
  }
}

export function getProjectStatusDot(status: ProjectStatus): string {
  switch (status) {
    case 'Active':
      return COLORS.success;
    case 'On Hold':
      return COLORS.warning;
    case 'Completed':
      return COLORS.info;
    case 'Cancelled':
      return COLORS.danger;
    default:
      return COLORS.primary;
  }
}

export function formatDueShort(value: string | null | undefined): string {
  if (!value) return 'No due date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const now = new Date();
  const sameDay =
    date.getUTCFullYear() === now.getUTCFullYear() &&
    date.getUTCMonth() === now.getUTCMonth() &&
    date.getUTCDate() === now.getUTCDate();
  if (sameDay) return 'Today';
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(now.getUTCDate() + 1);
  const isTomorrow =
    date.getUTCFullYear() === tomorrow.getUTCFullYear() &&
    date.getUTCMonth() === tomorrow.getUTCMonth() &&
    date.getUTCDate() === tomorrow.getUTCDate();
  if (isTomorrow) return 'Tomorrow';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatRelativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 60_000) return 'Just now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      activeOpacity={0.85}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        (disabled || loading) && { opacity: 0.65 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.primaryBtnText}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

export function InputField({
  leftIcon,
  rightElement,
  containerStyle,
  ...props
}: TextInputProps & {
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerStyle?: ViewStyle;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.inputWrap, containerStyle]}>
      {leftIcon ? <View style={styles.inputLeft}>{leftIcon}</View> : null}
      <TextInput
        placeholderTextColor="#9AA0B5"
        style={styles.input}
        autoCapitalize={props.autoCapitalize ?? 'none'}
        {...props}
      />
      {rightElement ? <View style={styles.inputRight}>{rightElement}</View> : null}
    </View>
  );
}

export function ScreenHeader({
  title,
  onBack,
  rightElement,
  badge,
}: {
  title: string;
  onBack?: () => void;
  rightElement?: React.ReactNode;
  badge?: string;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.headerRow}>
      <View style={styles.headerLeft}>
        {onBack ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onBack}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.backBtn}
          >
            <ArrowLeft size={21} color={colors.text} />
          </TouchableOpacity>
        ) : null}
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {badge ? (
          <View style={styles.betaBadge}>
            <Text style={styles.betaBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <View>{rightElement}</View>
    </View>
  );
}

export function OfflineStatusBanner({
  online,
  pendingTaskEdits,
}: {
  online: boolean;
  pendingTaskEdits: number;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (online && pendingTaskEdits === 0) return null;

  const message = pendingTaskEdits > 0
    ? `${pendingTaskEdits} task ${pendingTaskEdits === 1 ? 'change' : 'changes'} waiting to sync`
    : 'Offline — task changes will sync when you reconnect';
  return (
    <View
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      style={styles.offlineBanner}
    >
      {!online ? <WifiOff size={16} color={colors.warning} /> : null}
      <Text style={styles.offlineBannerText}>{message}</Text>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    primaryBtn: {
      height: 52,
      borderRadius: RADIUS.md,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
      ...CARD_SHADOW,
    },
    primaryBtnText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
    },
    inputWrap: {
      height: 50,
      backgroundColor: c.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: c.border,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
    },
    inputLeft: {
      marginRight: 10,
    },
    input: {
      flex: 1,
      fontSize: 15,
      color: c.text,
      paddingVertical: 0,
    },
    inputRight: {
      marginLeft: 8,
    },
    headerRow: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    backBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 19,
      fontWeight: '700',
      color: c.text,
    },
    betaBadge: {
      backgroundColor: c.surfaceMuted,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
    },
    betaBadgeText: {
      fontSize: 11,
      fontWeight: '600',
      color: c.textSecondary,
    },
    offlineBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 18,
      marginTop: 6,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
      backgroundColor: c.warningSoft,
    },
    offlineBannerText: {
      flex: 1,
      color: c.text,
      fontSize: 13,
      fontWeight: '600',
    },
  });
}
