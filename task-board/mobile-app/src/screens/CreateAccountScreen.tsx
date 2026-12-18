import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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

type Props = NativeStackScreenProps<AuthStackParamList, 'CreateAccount'>;

/** Remove zero-width/BOM chars mobile keyboards/paste can inject, so the
 *  length the user sees is the length sent to the server. */
function sanitizePasswordInput(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if ((code >= 0x200b && code <= 0x200d) || code === 0xfeff) continue;
    out += ch;
  }
  return out;
}

export function CreateAccountScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    signUp,
    signIn,
    verifyOtp,
    resendOtp,
    loading,
    error,
    clearError,
    pendingVerificationEmail,
    clearPendingVerification,
  } = useAuthStore();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [resentInfo, setResentInfo] = useState<string | null>(null);

  const handleRegister = async () => {
    clearError();
    setLocalError(null);
    if (!fullName.trim()) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      setLocalError('Please enter your email address.');
      return;
    }
    if (password.length < 8) {
      setLocalError(
        `Password is too short (${password.length}/8 characters). Use at least 8 characters.`,
      );
      return;
    }
    await signUp(fullName.trim(), email.trim(), password);
  };

  const handleVerify = async () => {
    clearError();
    setLocalError(null);
    if (!pendingVerificationEmail || otp.trim().length < 4) {
      setLocalError('Enter the verification code sent to your email.');
      return;
    }
    const verified = await verifyOtp(pendingVerificationEmail, otp.trim());
    if (verified) {
      const signInRes = await signIn(pendingVerificationEmail, password);
      if (signInRes !== 'signed_in') {
        navigation.navigate('SignIn');
      }
    }
  };

  const handleResend = async () => {
    if (!pendingVerificationEmail) return;
    setResentInfo(null);
    const ok = await resendOtp(pendingVerificationEmail);
    if (ok) {
      setResentInfo('A new verification code was sent.');
    }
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

          {pendingVerificationEmail ? (
            <>
              <Text style={styles.heading}>Verify Email</Text>
              <Text style={styles.subheading}>
                We sent a verification code to {pendingVerificationEmail}
              </Text>

              <View style={styles.form}>
                {shownError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{shownError}</Text>
                  </View>
                ) : null}
                {resentInfo ? (
                  <View style={styles.infoBanner}>
                    <Text style={styles.infoText}>{resentInfo}</Text>
                  </View>
                ) : null}

                <InputField
                  placeholder="Enter OTP code"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  onChangeText={setOtp}
                  editable={!loading}
                  leftIcon={<KeyRound size={18} color={colors.textMuted} />}
                />

                <PrimaryButton
                  label="Verify & Continue"
                  loading={loading}
                  onPress={handleVerify}
                  style={{ marginTop: 6 }}
                />

                <View style={styles.verifyActions}>
                  <TouchableOpacity onPress={handleResend}>
                    <Text style={styles.footerLink}>Resend Code</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={clearPendingVerification}>
                    <Text style={styles.footerMuted}>Change Email</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.heading}>Create Account</Text>
              <Text style={styles.subheading}>Join TaskBoard today</Text>

              <View style={styles.form}>
                {shownError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{shownError}</Text>
                  </View>
                ) : null}

                <InputField
                  placeholder="Full Name"
                  autoCapitalize="words"
                  value={fullName}
                  editable={!loading}
                  onChangeText={(t) => {
                    setFullName(t);
                    if (shownError) {
                      setLocalError(null);
                      clearError();
                    }
                  }}
                />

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

                {password.length > 0 ? (
                  <Text style={styles.hintText}>
                    {password.length} character{password.length === 1 ? '' : 's'}
                    {password.length < 8 ? ' — needs at least 8' : ''}
                  </Text>
                ) : null}

                <PrimaryButton
                  label="Create Account"
                  loading={loading}
                  onPress={handleRegister}
                  style={{ marginTop: 8 }}
                />
              </View>

              <View style={styles.footerRow}>
                <Text style={styles.footerMuted}>Already have an account? </Text>
                <TouchableOpacity onPress={() => navigation.navigate('SignIn')}>
                  <Text style={styles.footerLink}>Sign In</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
    footerRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: 26,
    },
    verifyActions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 8,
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
    hintText: {
      fontSize: 12,
      color: c.textMuted,
      marginTop: -6,
    },
    infoBanner: {
      backgroundColor: c.successSoft,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: RADIUS.sm,
    },
    infoText: {
      color: c.success,
      fontSize: 13,
      fontWeight: '600',
    },
  });
}
