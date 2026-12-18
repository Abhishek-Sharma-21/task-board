import React, { useMemo } from 'react';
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
import {
  Bell,
  ChevronRight,
  HelpCircle,
  Info,
  Palette,
  Settings,
  User,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AvatarCircle } from '../components/Common';
import { ProfileSkeleton } from '../components/Skeleton';
import { useAuthStore } from '../store/auth.store';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';

export function ProfileScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { user, signOut } = useAuthStore();
  const { appearanceTheme, setAppearanceTheme, reset } = useWorkspaceStore();

  const cycleTheme = () => {
    const order: Array<'System' | 'Light' | 'Dark'> = ['System', 'Light', 'Dark'];
    const idx = order.indexOf(appearanceTheme);
    setAppearanceTheme(order[(idx + 1) % order.length]);
  };

  const showInfo = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    reset();
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <ProfileSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        <View style={styles.profileHeader}>
          <AvatarCircle
            name={user?.name || 'Alex Johnson'}
            seed={user?.id}
            size={80}
          />
          <Text style={styles.name}>{user?.name || 'Alex Johnson'}</Text>
          <Text style={styles.email}>{user?.email || 'alex@taskboard.com'}</Text>
        </View>

        <View style={styles.menuCard}>
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate('MyProfile')}
          >
            <View style={styles.menuLeft}>
              <User size={19} color={colors.primary} />
              <Text style={styles.menuLabel}>My Profile</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate('Settings')}
          >
            <View style={styles.menuLeft}>
              <Settings size={19} color={colors.info} />
              <Text style={styles.menuLabel}>Settings</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate('NotificationSettings')}
          >
            <View style={styles.menuLeft}>
              <Bell size={19} color={colors.warning} />
              <Text style={styles.menuLabel}>Notifications</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.menuRow} onPress={cycleTheme}>
            <View style={styles.menuLeft}>
              <Palette size={19} color="#4F46E5" />
              <Text style={styles.menuLabel}>Appearance</Text>
            </View>
            <View style={styles.menuRightVal}>
              <Text style={styles.valueText}>{appearanceTheme}</Text>
              <ChevronRight size={18} color={colors.textMuted} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.menuRow}
            onPress={() =>
              showInfo('Help & Support', 'Need help? Contact TaskBoard workspace support.')
            }
          >
            <View style={styles.menuLeft}>
              <HelpCircle size={19} color={colors.success} />
              <Text style={styles.menuLabel}>Help & Support</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.menuRow}
            onPress={() =>
              showInfo('About TaskBoard', 'TaskBoard Mobile v1.0.0\nConnected to TaskBoard API.')
            }
          >
            <View style={styles.menuLeft}>
              <Info size={19} color={colors.warning} />
              <Text style={styles.menuLabel}>About TaskBoard</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          activeOpacity={0.82}
          style={styles.signOutCard}
          onPress={handleSignOut}
        >
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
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
  profileHeader: {
    alignItems: 'center',
    marginBottom: 24,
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
  menuCard: {
    backgroundColor: c.surface,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: c.text,
  },
  menuRightVal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  valueText: {
    fontSize: 13,
    color: c.textSecondary,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: 46,
  },
  signOutCard: {
    marginTop: 18,
    backgroundColor: '#FFF5F5',
    borderRadius: RADIUS.lg,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },
  signOutText: {
    fontSize: 15,
    fontWeight: '700',
    color: c.danger,
  },
  });
}
