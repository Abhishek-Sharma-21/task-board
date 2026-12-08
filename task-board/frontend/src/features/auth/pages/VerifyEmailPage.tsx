import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const pendingVerificationEmail = useAuthStore((s) => s.pendingVerificationEmail);
  const [email, setEmail] = useState(searchParams.get('email') ?? pendingVerificationEmail ?? '');
  const [otp, setOtp] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const { verifyEmail, resendVerification, loading, error, clearError } = useAuthStore();

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setInfo(null);
    try {
      await verifyEmail({ email: email.trim().toLowerCase(), otp: otp.trim() });
      setInfo('Email verified successfully. You can now sign in.');
      setTimeout(() => navigate(`/login?email=${encodeURIComponent(email.trim().toLowerCase())}`), 800);
    } catch {
      // store handles error
    }
  }

  async function handleResend() {
    clearError();
    setInfo(null);
    try {
      await resendVerification(email.trim().toLowerCase());
      setInfo('A new OTP has been sent to your email.');
    } catch {
      // store handles error
    }
  }

  return (
    <div style={{ background: '#F6F5F2', minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 24, padding: 32, boxShadow: '0 1px 2px rgba(27,29,42,.04)' }}>
        <button onClick={() => navigate('/login')} style={{ background: 'none', border: 0, color: '#4F46E5', cursor: 'pointer', padding: 0, marginBottom: 20, fontWeight: 600 }}>← Back to sign in</button>
        <h1 style={{ margin: '0 0 8px', fontSize: 36, lineHeight: 1.1, letterSpacing: '-0.03em' }}>Verify your email</h1>
        <p style={{ margin: '0 0 24px', color: '#4A4E63', lineHeight: 1.5 }}>Enter the 6-digit OTP sent to your email address.</p>

        <form onSubmit={handleVerify} style={{ display: 'grid', gap: 14 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" required style={{ padding: 12, borderRadius: 12, border: '1px solid #D9D7D1', fontSize: 15 }} />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>OTP</span>
            <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" inputMode="numeric" required minLength={6} maxLength={6} style={{ padding: 12, borderRadius: 12, border: '1px solid #D9D7D1', fontSize: 18, letterSpacing: 4 }} />
          </label>
          {error && <div style={{ color: '#B91C1C', fontSize: 14, background: '#FEF2F2', padding: '10px 12px', borderRadius: 10 }}>{error}</div>}
          {info && <div style={{ color: '#166534', fontSize: 14, background: '#F0FDF4', padding: '10px 12px', borderRadius: 10 }}>{info}</div>}
          <button className="landing-btn" type="submit" disabled={loading} style={{ width: '100%', marginTop: 4, opacity: loading ? 0.7 : 1 }}>
            {loading ? 'Please wait...' : 'Verify email'}
          </button>
          <button type="button" className="btn-ghost" disabled={loading || !email.trim()} onClick={() => void handleResend()} style={{ minHeight: 40, padding: '0 14px' }}>
            Resend OTP
          </button>
        </form>
      </div>
    </div>
  );
}
