import React, { useCallback, useMemo } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenHeader } from '../components/Common';
import { SettingsSkeleton } from '../components/Skeleton';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AppStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    preferences,
    appearanceTheme,
    language,
    loading,
    setAppearanceTheme,
    setLanguage,
    revalidateIfStale,
  } = useWorkspaceStore();

  useFocusEffect(
    useCallback(() => {
      void revalidateIfStale();
    }, [revalidateIfStale]),
  );

  const notificationStatus = preferences?.dnd.pausedUntil
    ? 'Paused'
    : preferences?.dnd.enabled
      ? 'Quiet hours on'
      : 'Customize';

  const cycleTheme = () => {
    const order: Array<'System' | 'Light' | 'Dark'> = ['System', 'Light', 'Dark'];
    setAppearanceTheme(order[(order.indexOf(appearanceTheme) + 1) % order.length]);
  };

  const cycleLanguage = () => {
    const langs = ['English', 'Spanish', 'Hindi'];
    const idx = langs.indexOf(language);
    setLanguage(langs[(idx + 1) % langs.length]);
  };

  const showSupport = () => {
    if (Platform.OS === 'web') {
      window.alert('Support is available through your TaskBoard workspace administrator.');
    } else {
      Alert.alert(
        'Help & Support',
        'Support is available through your TaskBoard workspace administrator.',
      );
    }
  };

  // Preferences arrive with the initial workspace load; skeletonize until
  // they land instead of flashing default switch states that then flip.
  if (loading && preferences == null) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <ScreenHeader
          title="Settings"
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        />
        <SettingsSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader
        title="Settings"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Account Settings</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => navigation.navigate('NotificationSettings')}
          >
            <Text style={styles.rowLabel}>Notification Settings</Text>
            <View style={styles.rightVal}>
              <Text style={styles.valText}>{notificationStatus}</Text>
              <ChevronRight size={18} color={colors.textMuted} />
            </View>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Appearance</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={cycleTheme}>
            <Text style={styles.rowLabel}>Theme</Text>
            <View style={styles.rightVal}>
              <Text style={styles.valText}>{appearanceTheme}</Text>
              <ChevronRight size={18} color={colors.textMuted} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.row} onPress={cycleLanguage}>
            <Text style={styles.rowLabel}>Language</Text>
            <View style={styles.rightVal}>
              <Text style={styles.valText}>{language}</Text>
              <ChevronRight size={18} color={colors.textMuted} />
            </View>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Support</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={showSupport}>
            <Text style={styles.rowLabel}>Help & Support</Text>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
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
    paddingBottom: 30,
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
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: c.text,
  },
  rightVal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  valText: {
    fontSize: 13,
    color: c.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: 16,
  },
  });
}
