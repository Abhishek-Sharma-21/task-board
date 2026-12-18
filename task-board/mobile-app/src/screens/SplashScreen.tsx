import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '../components/Common';
import { useAuthStore } from '../store/auth.store';
import { useTheme } from '../theme/ThemeContext';
import { type ThemeColors } from '../theme/tokens';

export function SplashScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const dismissSplash = useAuthStore((s) => s.dismissSplash);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.centerContent}>
        <Text style={styles.title}>TaskBoard</Text>
        <Text style={styles.subtitle}>Plan • Organize • Achieve</Text>
      </View>

      <View style={styles.bottomActions}>
        <PrimaryButton label="Get Started" onPress={dismissSplash} />
      </View>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.surface,
      justifyContent: 'space-between',
    },
    centerContent: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 28,
    },
    title: {
      fontSize: 32,
      fontWeight: '800',
      color: c.text,
      letterSpacing: -0.5,
    },
    subtitle: {
      marginTop: 8,
      fontSize: 15,
      fontWeight: '500',
      color: c.textSecondary,
    },
    bottomActions: {
      paddingHorizontal: 24,
      paddingBottom: 28,
    },
  });
}
