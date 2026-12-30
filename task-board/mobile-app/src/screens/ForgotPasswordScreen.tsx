import React, { useEffect, useMemo, useState } from 'react';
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
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { InputField, PrimaryButton } from '../components/Common';
import { useAuthStore } from '../store/auth.store';
import { RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;
type Step = 'email' | 'otp' | 'password' | 'done';

const RESEND_COOLDOWN_SECONDS = 60;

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

export function ForgotPasswordScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    requestPasswordReset,
    verifyResetOtp,
    resetPassword,
    loading,
    error,
    clearError,
  } = useAuthStore();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    clearError();
  }, [clearError]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((prev) => Math.max(prev - 1, 0)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const shownError = localError || error;

  const backToSignIn = () => {
    clearError();
    const normalizedEmail = email.trim().toLowerCase();
    navigation.navigate('SignIn', normalizedEmail ? { email: normalizedEmail } : undefined);
  };

  const handleRequestOtp = async () => {
    clearError();
    setLocalError(null);
    setInfo(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    const message = await requestPasswordReset(normalizedEmail);
    if (message !== null) {
      setEmail(normalizedEmail);
      setOtp('');
      setResetToken(null);
      setInfo(message);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStep('otp');
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || loading) return;
    clearError();
    setLocalError(null);
    setInfo(null);
    const normalizedEmail = email.trim().toLowerCase();
    const message = await requestPasswordReset(normalizedEmail);
    if (message !== null) {
      setOtp('');
      setInfo(message);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    }
  };

  const handleVerifyOtp = async () => {
    clearError();
    setLocalError(null);
    setInfo(null);
    const trimmedOtp = otp.replace(/\D/g, '').trim();
    if (trimmedOtp.length !== 6) {
      setLocalError('Please enter the 6-digit verification code.');
      return;
    }
    const result = await verifyResetOtp(email.trim().toLowerCase(), trimmedOtp);
    if (result) {
      setResetToken(result.resetToken);
      setInfo(null);
      setStep('password');
    }
  };

  const handleResetPassword = async () => {
    clearError();
    setLocalError(null);
    setInfo(null);

    if (!resetToken) {
      setLocalError('Reset session expired. Please request a new code.');
      setStep('email');
      return;
    }

    const sanitizedNew = sanitizePasswordInput(newPassword);
    const sanitizedConfirm = sanitizePasswordInput(confirmPassword);

    if (sanitizedNew.length < 8) {
      setLocalError(`Password is too short (${sanitizedNew.length}/8 characters). Use at least 8 characters.`);
      return;
    }
    if (sanitizedNew.length > 256) {
      setLocalError('Password must be 256 characters or fewer.');
      return;
    }
    if (sanitizedNew !== sanitizedConfirm) {
      setLocalError('Passwords do not match.');
      return;
    }

    const ok = await resetPassword(resetToken, sanitizedNew);
    if (ok) {
      setResetToken(null);
      setNewPassword('');
      setConfirmPassword('');
      setStep('done');
    }
  };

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

          {step === 'email' && (
            <>
              <Text style={styles.heading}>Forgot Password?</Text>
              <Text style={styles.subheading}>
                Enter your account email and we&apos;ll send a 6-digit reset code.
              </Text>

              <View style={styles.form}>
                {shownError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{shownError}</Text>
                  </View>
                ) : null}

                <InputField
                  placeholder="Email address"
                  keyboardType="email-address"
                  autoComplete="email"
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

                <PrimaryButton
                  label="Send Reset Code"
                  loading={loading}
                  onPress={handleRequestOtp}
                  style={{ marginTop: 6 }}
                />
              </View>
            </>
          )}

          {step === 'otp' && (
            <>
              <Text style={styles.heading}>Enter Reset Code</Text>
              <Text style={styles.subheading}>
                We sent a 6-digit code to {email} if an account matches. It expires in 10 minutes.
              </Text>

              <View style={styles.form}>
                {shownError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{shownError}</Text>
                  </View>
                ) : null}
                {info ? (
                  <View style={styles.infoBanner}>
                    <Text style={styles.infoText}>{info}</Text>
                  </View>
                ) : null}

                <InputField
                  placeholder="6-digit OTP"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  editable={!loading}
                  onChangeText={(t) => {
                    setOtp(t.replace(/\D/g, '').slice(0, 6));
                    if (shownError) {
                      setLocalError(null);
                      clearError();
                    }
                  }}
                  leftIcon={<KeyRound size={18} color={colors.textMuted} />}
                />

                <PrimaryButton
                  label="Verify Code"
                  loading={loading}
                  onPress={handleVerifyOtp}
                  style={{ marginTop: 6 }}
                />

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    disabled={loading || cooldown > 0}
                    onPress={handleResendOtp}
                  >
                    <Text style={cooldown > 0 ? styles.footerMuted : styles.footerLink}>
                      {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend Code'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={loading}
                    onPress={() => {
                      clearError();
                      setLocalError(null);
                      setInfo(null);
                      setOtp('');
                      setStep('email');
                    }}
                  >
                    <Text style={styles.footerMuted}>Change Email</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}

          {step === 'password' && (
            <>
              <Text style={styles.heading}>Set New Password</Text>
              <Text style={styles.subheading}>
                Choose a new password with at least 8 characters for {email}.
              </Text>

              <View style={styles.form}>
                {shownError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{shownError}</Text>
                  </View>
                ) : null}

                <InputField
                  placeholder="New password"
                  secureTextEntry={!showNewPassword}
                  autoCorrect={false}
                  spellCheck={false}
                  value={newPassword}
                  editable={!loading}
                  onChangeText={(t) => {
                    setNewPassword(sanitizePasswordInput(t));
                    if (shownError) {
                      setLocalError(null);
                      clearError();
                    }
                  }}
                  leftIcon={<Lock size={18} color={colors.textMuted} />}
                  rightElement={
                    <TouchableOpacity onPress={() => setShowNewPassword((p) => !p)}>
                      {showNewPassword ? (
                        <Eye size={19} color={colors.textMuted} />
                      ) : (
                        <EyeOff size={19} color={colors.textMuted} />
                      )}
                    </TouchableOpacity>
                  }
                />

                <InputField
                  placeholder="Confirm new password"
                  secureTextEntry={!showConfirmPassword}
                  autoCorrect={false}
                  spellCheck={false}
                  value={confirmPassword}
                  editable={!loading}
                  onChangeText={(t) => {
                    setConfirmPassword(sanitizePasswordInput(t));
                    if (shownError) {
                      setLocalError(null);
                      clearError();
                    }
                  }}
                  leftIcon={<Lock size={18} color={colors.textMuted} />}
                  rightElement={
                    <TouchableOpacity onPress={() => setShowConfirmPassword((p) => !p)}>
                      {showConfirmPassword ? (
                        <Eye size={19} color={colors.textMuted} />
                      ) : (
                        <EyeOff size={19} color={colors.textMuted} />
                      )}
                    </TouchableOpacity>
                  }
                />

                {newPassword.length > 0 && newPassword.length < 8 ? (
                  <Text style={styles.hintText}>
                    {newPassword.length}/8 characters minimum
                  </Text>
                ) : null}

                <PrimaryButton
                  label="Update Password"
                  loading={loading}
                  onPress={handleResetPassword}
                  style={{ marginTop: 6 }}
                />
              </View>
            </>
          )}

          {step === 'done' && (
            <View style={styles.doneWrap}>
              <View style={styles.doneIcon}>
                <CheckCircle2 size={34} color={colors.success} />
              </View>
              <Text style={styles.heading}>Password Updated</Text>
              <Text style={styles.subheading}>
                Your password has been reset successfully. For your security, existing sessions have been signed out.
              </Text>
              <PrimaryButton
                label="Return to Sign In"
                onPress={backToSignIn}
                style={{ width: '100%', marginTop: 18 }}
              />
            </View>
          )}

          {step !== 'done' ? (
            <View style={styles.footerRow}>
              <TouchableOpacity onPress={backToSignIn}>
                <Text style={styles.footerLink}>← Back to Sign In</Text>
              </TouchableOpacity>
            </View>
          ) : null}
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
      lineHeight: 20,
    },
    form: {
      marginTop: 22,
      gap: 14,
    },
    actionRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 8,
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
    hintText: {
      fontSize: 12,
      color: c.textMuted,
      marginTop: -6,
    },
    doneWrap: {
      alignItems: 'center',
    },
    doneIcon: {
      width: 64,
      height: 64,
      borderRadius: 20,
      backgroundColor: c.successSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
  });
}
