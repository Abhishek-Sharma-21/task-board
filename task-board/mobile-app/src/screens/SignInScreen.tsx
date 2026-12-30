import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { InputField, PrimaryButton } from '../components/Common';
import { useAuthStore } from '../store/auth.store';
import { RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;

/** Remove zero-width/BOM chars mobile keyboards/paste can inject. */
function sanitizePasswordInput(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if ((code >= 0x200b && code <= 0x200d) || code === 0xfeff) continue;
    out += ch;
  }
  return out;
}

export function SignInScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    signIn,
    verifyOtp,
    resendOtp,
    loading,
    error,
    clearError,
    pendingVerificationEmail,
    clearPendingVerification,
  } = useAuthStore();

  const [email, setEmail] = useState(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (route.params?.email) {
      setEmail(route.params.email);
      setPassword('');
    }
  }, [route.params?.email]);

  const handleSignIn = async () => {
    clearError();
    setLocalError(null);
    if (!email.trim() || !password) {
      setLocalError('Please enter your email address and password.');
      return;
    }
    await signIn(email.trim(), password);
  };

  const handleVerifyOtp = async () => {
    if (!pendingVerificationEmail || !otpCode.trim()) return;
    const ok = await verifyOtp(pendingVerificationEmail, otpCode.trim());
    if (ok) {
      setOtpCode('');
      await signIn(pendingVerificationEmail, password);
    }
  };

  const handleForgotPassword = () => {
    clearError();
    setLocalError(null);
    const trimmedEmail = email.trim();
    navigation.navigate('ForgotPassword', trimmedEmail ? { email: trimmedEmail } : undefined);
  };

  const shownError = localError || error;

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.brand}>TaskBoard</Text>

          <Text style={styles.heading}>Welcome Back 👋</Text>
          <Text style={styles.subheading}>Sign in to continue</Text>

          <View style={styles.form}>
            {shownError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{shownError}</Text>
              </View>
            ) : null}

            <InputField
              placeholder="Email address"
              keyboardType="email-address"
              value={email}
              editable={!loading}
              onChangeText={(t) => {
                setEmail(t);
                if (shownError) {
                  setLocalError(null);
                  clearError();
                }
              }}
              leftIcon={<Mail size={18} color={colors.textMuted} />}
            />

            <InputField
              placeholder="Password"
              secureTextEntry={!showPassword}
              autoCorrect={false}
              spellCheck={false}
              value={password}
              editable={!loading}
              onChangeText={(t) => {
                setPassword(sanitizePasswordInput(t));
                if (shownError) {
                  setLocalError(null);
                  clearError();
                }
              }}
              leftIcon={<Lock size={18} color={colors.textMuted} />}
              rightElement={
                <TouchableOpacity onPress={() => setShowPassword((p) => !p)}>
                  {showPassword ? (
                    <Eye size={19} color={colors.textMuted} />
                  ) : (
                    <EyeOff size={19} color={colors.textMuted} />
                  )}
                </TouchableOpacity>
              }
            />

            <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotWrap}>
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>

            <PrimaryButton
              label="Sign In"
              loading={loading}
              onPress={handleSignIn}
              style={{ marginTop: 8 }}
            />
          </View>

          <View style={styles.footerRow}>
            <Text style={styles.footerMuted}>Don&apos;t have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('CreateAccount')}>
              <Text style={styles.footerLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={Boolean(pendingVerificationEmail)}
        transparent
        animationType="fade"
        onRequestClose={clearPendingVerification}
      >
        <Pressable style={styles.modalBackdrop} onPress={clearPendingVerification}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Verify Your Email</Text>
            <Text style={styles.modalSub}>
              Enter the 6-digit verification code sent to {pendingVerificationEmail}
            </Text>
            {error ? (
              <View style={[styles.errorBanner, { marginTop: 10 }]}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
            <InputField
              placeholder="Enter 6-digit OTP"
              keyboardType="number-pad"
              maxLength={6}
              value={otpCode}
              onChangeText={setOtpCode}
              editable={!loading}
              leftIcon={<KeyRound size={18} color={colors.textMuted} />}
              containerStyle={{ marginTop: 14 }}
            />
            <PrimaryButton
              label="Verify Email"
              loading={loading}
              onPress={handleVerifyOtp}
              style={{ marginTop: 14 }}
            />
            <View style={styles.modalLinks}>
              <TouchableOpacity
                onPress={() => pendingVerificationEmail && resendOtp(pendingVerificationEmail)}
              >
                <Text style={styles.footerLink}>Resend OTP</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={clearPendingVerification}>
                <Text style={styles.footerMuted}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.background,
    },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: 28,
      justifyContent: 'center',
    },
    brand: {
      fontSize: 20,
      fontWeight: '800',
      color: c.primary,
      textAlign: 'center',
      letterSpacing: -0.3,
      marginBottom: 18,
    },
    heading: {
      fontSize: 26,
      fontWeight: '800',
      color: c.text,
      textAlign: 'center',
    },
    subheading: {
      marginTop: 6,
      fontSize: 14,
      color: c.textSecondary,
      textAlign: 'center',
    },
    form: {
      marginTop: 22,
      gap: 14,
    },
    forgotWrap: {
      alignSelf: 'flex-end',
      marginTop: -2,
    },
    forgotText: {
      fontSize: 13,
      fontWeight: '600',
      color: c.primary,
    },
    footerRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: 26,
    },
    footerMuted: {
      fontSize: 14,
      color: c.textSecondary,
    },
    footerLink: {
      fontSize: 14,
      fontWeight: '700',
      color: c.primary,
    },
    errorBanner: {
      backgroundColor: c.dangerSoft,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: RADIUS.sm,
    },
    errorText: {
      color: c.danger,
      fontSize: 13,
      fontWeight: '500',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'center',
      padding: 24,
    },
    modalCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.xl,
      padding: 22,
    },
    modalTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: c.text,
    },
    modalSub: {
      marginTop: 6,
      fontSize: 13,
      color: c.textSecondary,
      lineHeight: 18,
    },
    modalLinks: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 16,
    },
  });
}
