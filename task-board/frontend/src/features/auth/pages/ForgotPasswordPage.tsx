import { useEffect, useState } from 'react';
import { Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';

type Step = 'email' | 'otp' | 'password' | 'done';

const RESEND_COOLDOWN_SECONDS = 60;

/** Strip zero-width/BOM characters that paste or keyboards can inject. */
function sanitizePasswordInput(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if ((code >= 0x200b && code <= 0x200d) || code === 0xfeff) continue;
    out += ch;
  }
  return out;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  borderRadius: 12,
  border: '1px solid #D9D7D1',
  fontSize: 15,
};

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { requestPasswordReset, verifyResetOtp, resetPassword, loading, error, clearError } =
    useAuthStore();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(searchParams.get('email') ?? '');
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
    const timer = window.setTimeout(() => setCooldown((prev) => Math.max(prev - 1, 0)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const shownError = localError ?? error;

  const backToSignIn = () => {
    clearError();
    const normalizedEmail = email.trim().toLowerCase();
    navigate(normalizedEmail ? `/login?email=${encodeURIComponent(normalizedEmail)}` : '/login');
  };

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setLocalError(null);
    setInfo(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setLocalError('Please enter your email address.');
      return;
    }
    try {
      const message = await requestPasswordReset(normalizedEmail);
      setEmail(normalizedEmail);
      setOtp('');
      setResetToken(null);
      setInfo(message);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStep('otp');
    } catch {
      // store handles error
    }
  }

  async function handleResendOtp() {
    if (cooldown > 0 || loading) return;
    clearError();
    setLocalError(null);
    setInfo(null);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const message = await requestPasswordReset(normalizedEmail);
      setOtp('');
      setInfo(message);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch {
      // store handles error
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setLocalError(null);
    setInfo(null);
    const trimmedOtp = otp.trim();
    if (trimmedOtp.length !== 6) {
      setLocalError('Please enter the 6-digit verification code.');
      return;
    }
    try {
      const result = await verifyResetOtp({
        email: email.trim().toLowerCase(),
        otp: trimmedOtp,
      });
      setResetToken(result.resetToken);
      setInfo(null);
      setStep('password');
    } catch {
      // store handles error
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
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
      setLocalError('Password must be at least 8 characters long.');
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

    try {
      await resetPassword({ resetToken, newPassword: sanitizedNew });
      setResetToken(null);
      setNewPassword('');
      setConfirmPassword('');
      setStep('done');
    } catch {
      // store handles error
    }
  }

  return (
    <div style={{ background: '#F6F5F2', minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 24, padding: 32, boxShadow: '0 1px 2px rgba(27,29,42,.04)' }}>
        <button
          type="button"
          onClick={backToSignIn}
          style={{ background: 'none', border: 0, color: '#4F46E5', cursor: 'pointer', padding: 0, marginBottom: 20, fontWeight: 600 }}
        >
          ← Back to sign in
        </button>

        {step === 'email' && (
          <>
            <h1 style={{ margin: '0 0 8px', fontSize: 34, lineHeight: 1.1, letterSpacing: '-0.03em' }}>
              Forgot password?
            </h1>
            <p style={{ margin: '0 0 24px', color: '#4A4E63', lineHeight: 1.5 }}>
              Enter your account email and we&apos;ll send you a 6-digit code to reset your password.
            </p>
            <form onSubmit={handleRequestOtp} style={{ display: 'grid', gap: 14 }}>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>Email</span>
                <input
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError || error) {
                      setLocalError(null);
                      clearError();
                    }
                  }}
                  placeholder="you@example.com"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  style={inputStyle}
                />
              </label>
              {shownError && (
                <div role="alert" style={{ color: '#B91C1C', fontSize: 14, background: '#FEF2F2', padding: '10px 12px', borderRadius: 10 }}>
                  {shownError}
                </div>
              )}
              <button
                className="landing-btn"
                type="submit"
                disabled={loading}
                style={{ width: '100%', marginTop: 4, opacity: loading ? 0.7 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
              >
                {loading ? 'Sending code...' : 'Send reset code'}
              </button>
            </form>
          </>
        )}

        {step === 'otp' && (
          <>
            <h1 style={{ margin: '0 0 8px', fontSize: 34, lineHeight: 1.1, letterSpacing: '-0.03em' }}>
              Enter reset code
            </h1>
            <p style={{ margin: '0 0 24px', color: '#4A4E63', lineHeight: 1.5 }}>
              We sent a 6-digit code to <strong>{email}</strong> if an account matches. It expires in 10 minutes.
            </p>
            <form onSubmit={handleVerifyOtp} style={{ display: 'grid', gap: 14 }}>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>6-digit OTP</span>
                <input
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (localError || error) {
                      setLocalError(null);
                      clearError();
                    }
                  }}
                  placeholder="123456"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  minLength={6}
                  maxLength={6}
                  style={{ ...inputStyle, fontSize: 18, letterSpacing: 6 }}
                />
              </label>
              {shownError && (
                <div role="alert" style={{ color: '#B91C1C', fontSize: 14, background: '#FEF2F2', padding: '10px 12px', borderRadius: 10 }}>
                  {shownError}
                </div>
              )}
              {info && (
                <div style={{ color: '#166534', fontSize: 14, background: '#F0FDF4', padding: '10px 12px', borderRadius: 10 }}>
                  {info}
                </div>
              )}
              <button
                className="landing-btn"
                type="submit"
                disabled={loading}
                style={{ width: '100%', marginTop: 4, opacity: loading ? 0.7 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
              >
                {loading ? 'Verifying...' : 'Verify code'}
              </button>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <button
                  type="button"
                  disabled={loading || cooldown > 0}
                  onClick={() => void handleResendOtp()}
                  style={{
                    background: 'none',
                    border: 0,
                    color: cooldown > 0 ? '#6B7280' : '#4F46E5',
                    cursor: loading || cooldown > 0 ? 'not-allowed' : 'pointer',
                    padding: 0,
                    fontSize: 14,
                    fontWeight: 600,
                  }}
                >
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    clearError();
                    setLocalError(null);
                    setInfo(null);
                    setOtp('');
                    setStep('email');
                  }}
                  style={{
                    background: 'none',
                    border: 0,
                    color: '#4A4E63',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: 14,
                    fontWeight: 500,
                  }}
                >
                  Change email
                </button>
              </div>
            </form>
          </>
        )}

        {step === 'password' && (
          <>
            <h1 style={{ margin: '0 0 8px', fontSize: 34, lineHeight: 1.1, letterSpacing: '-0.03em' }}>
              Set new password
            </h1>
            <p style={{ margin: '0 0 24px', color: '#4A4E63', lineHeight: 1.5 }}>
              Choose a new password with at least 8 characters for <strong>{email}</strong>.
            </p>
            <form onSubmit={handleResetPassword} style={{ display: 'grid', gap: 14 }}>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>New password</span>
                <div style={{ position: 'relative' }}>
                  <input
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(sanitizePasswordInput(e.target.value));
                      if (localError || error) {
                        setLocalError(null);
                        clearError();
                      }
                    }}
                    placeholder="At least 8 characters"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={256}
                    style={{ ...inputStyle, paddingRight: 44 }}
                  />
                  <button
                    type="button"
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 0,
                      color: '#6B7280',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    {showNewPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
              </label>
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>Confirm new password</span>
                <div style={{ position: 'relative' }}>
                  <input
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(sanitizePasswordInput(e.target.value));
                      if (localError || error) {
                        setLocalError(null);
                        clearError();
                      }
                    }}
                    placeholder="Re-enter your new password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={256}
                    style={{ ...inputStyle, paddingRight: 44 }}
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 0,
                      color: '#6B7280',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    {showConfirmPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
              </label>
              {newPassword.length > 0 && newPassword.length < 8 && (
                <div style={{ color: '#6B7280', fontSize: 13 }}>
                  {newPassword.length}/8 characters minimum
                </div>
              )}
              {shownError && (
                <div role="alert" style={{ color: '#B91C1C', fontSize: 14, background: '#FEF2F2', padding: '10px 12px', borderRadius: 10 }}>
                  {shownError}
                </div>
              )}
              <button
                className="landing-btn"
                type="submit"
                disabled={loading}
                style={{ width: '100%', marginTop: 4, opacity: loading ? 0.7 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
              >
                {loading ? 'Updating password...' : 'Update password'}
              </button>
            </form>
          </>
        )}

        {step === 'done' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: '#F0FDF4', display: 'grid', placeItems: 'center', color: '#166534' }}>
              <CheckCircle2 size={28} />
            </div>
            <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.1, letterSpacing: '-0.03em' }}>
              Password updated
            </h1>
            <p style={{ margin: 0, color: '#4A4E63', lineHeight: 1.5 }}>
              Your password has been reset successfully. For your security, existing sessions have been signed out.
            </p>
            <button
              className="landing-btn"
              type="button"
              onClick={backToSignIn}
              style={{ width: '100%', marginTop: 4, cursor: 'pointer' }}
            >
              Return to sign in
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
