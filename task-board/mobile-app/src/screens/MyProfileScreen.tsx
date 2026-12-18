import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { authApi } from '../api/endpoints';
import { AvatarCircle, ScreenHeader } from '../components/Common';
import { useAuthStore } from '../store/auth.store';
import { runSwr } from '../lib/swr-cache';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AuthUser } from '../types/models';
import type { AppStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AppStackParamList, 'MyProfile'>;

/** Account page opened from Profile → "My Profile" (replaces the old alert
 *  dialog). Seeded instantly from the auth store and revalidated in the
 *  background via /auth/me using SWR. */
export function MyProfileScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const storedUser = useAuthStore((s) => s.user);
  const [user, setUser] = useState<AuthUser | null>(storedUser);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      runSwr<AuthUser>(
        'auth-me',
        async () => (await authApi.me()).user,
        {
          isCancelled: () => cancelled,
          onData: (fresh) => {
            setUser(fresh);
            useAuthStore.setState({ user: fresh });
          },
          onLoadingChange: () => undefined,
          onError: () => undefined,
        },
      );
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const displayName = user?.name || storedUser?.name || 'TaskBoard user';
  const displayEmail = user?.email || storedUser?.email || '';

  const rows: { label: string; value: string }[] = [
    { label: 'Name', value: displayName },
    { label: 'Email', value: displayEmail },
    ...(user?.platformRole ? [{ label: 'Platform role', value: user.platformRole }] : []),
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader title="My Profile" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <AvatarCircle name={displayName} seed={user?.id ?? storedUser?.id} size={80} />
          <Text style={styles.name}>{displayName}</Text>
          {displayEmail ? <Text style={styles.email}>{displayEmail}</Text> : null}
        </View>

        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.card}>
          {rows.map((row, idx) => (
            <View key={row.label} style={[styles.row, idx > 0 && styles.rowDivider]}>
              <Text style={styles.rowLabel}>{row.label}</Text>
              <Text style={styles.rowValue} numberOfLines={1}>
                {row.value}
              </Text>
            </View>
          ))}
        </View>

        <Text style={styles.hint}>
          Notification preferences are managed in Settings → Notification Settings and apply to
          this account on web and mobile.
        </Text>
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
    paddingTop: 22,
    paddingBottom: 30,
  },
  header: {
    alignItems: 'center',
    marginBottom: 8,
  },
  name: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: '800',
    color: c.text,
  },
  email: {
    marginTop: 3,
    fontSize: 13,
    color: c.textSecondary,
  },
  sectionTitle: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '700',
    color: c.textSecondary,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    ...CARD_SHADOW,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: c.borderSoft,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: c.textSecondary,
  },
  rowValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 15,
    fontWeight: '600',
    color: c.text,
  },
  hint: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 18,
    color: c.textSecondary,
  },
  });
}
