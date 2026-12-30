import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { AuthSplashScreen } from '../components/AuthSplashScreen';
import { useAuthStore } from '../store/auth.store';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const onSuccess = () => navigate('/dashboard');
  const onBack = () => navigate('/');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login, register, loading, error, clearError, setWorkspacePreparing } = useAuthStore();
  const isBusy = loading || submitting;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    clearError();
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const result = await register({ name, email, password });
        if (result.requiresEmailVerification) {
          navigate(`/verify-email?email=${encodeURIComponent(result.email)}`);
          return;
        }
      }
      setWorkspacePreparing(true);
      const loginResult = await login({ email, password });
      if (loginResult.requiresEmailVerification) {
        navigate(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      await useOrganizationStore
        .getState()
        .fetchOrganizations({ limit: 100, sortBy: 'createdAt', sortOrder: 'DESC' })
        .catch(() => undefined);
      setWorkspacePreparing(false);
      onSuccess();
    } catch {
      // store handles error
    } finally {
      setWorkspacePreparing(false);
      setSubmitting(false);
    }
  };

  if (isBusy) {
    return <AuthSplashScreen mode={mode} />;
  }

  return (
    <div style={{ background: '#F6F5F2', minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 24, padding: 32, boxShadow: '0 1px 2px rgba(27,29,42,.04)' }}>
        <button onClick={onBack} style={{ background: 'none', border: 0, color: '#4F46E5', cursor: 'pointer', padding: 0, marginBottom: 20, fontWeight: 600 }}>← Back</button>
        <h1 style={{ margin: '0 0 8px', fontSize: 36, lineHeight: 1.1, letterSpacing: '-0.03em' }}>
          {mode === 'signup' ? 'Create account' : 'Welcome back'}
        </h1>
        <p style={{ margin: '0 0 24px', color: '#4A4E63', lineHeight: 1.5 }}>
          {mode === 'signup' ? 'Start organizing your work in TaskSpace.' : 'Sign in to continue to TaskSpace.'}
        </p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 20, background: '#F6F5F2', padding: 4, borderRadius: 12 }}>
          <button type="button" disabled={isBusy} onClick={() => { setMode('signin'); clearError(); }} style={{ flex: 1, padding: '10px 12px', borderRadius: 9, border: 0, cursor: isBusy ? 'not-allowed' : 'pointer', fontWeight: 600, background: mode === 'signin' ? '#fff' : 'transparent', color: '#1B1D2A', opacity: isBusy ? 0.7 : 1 }}>Sign in</button>
          <button type="button" disabled={isBusy} onClick={() => { setMode('signup'); clearError(); }} style={{ flex: 1, padding: '10px 12px', borderRadius: 9, border: 0, cursor: isBusy ? 'not-allowed' : 'pointer', fontWeight: 600, background: mode === 'signup' ? '#fff' : 'transparent', color: '#1B1D2A', opacity: isBusy ? 0.7 : 1 }}>Sign up</button>
        </div>

        <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
          {mode === 'signup' && (
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required minLength={2} style={{ padding: 12, borderRadius: 12, border: '1px solid #D9D7D1', fontSize: 15 }} />
            </label>
          )}
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" required style={{ padding: 12, borderRadius: 12, border: '1px solid #D9D7D1', fontSize: 15 }} />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Password</span>
            <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" type="password" required minLength={8} style={{ padding: 12, borderRadius: 12, border: '1px solid #D9D7D1', fontSize: 15 }} />
          </label>
          {mode === 'signin' && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -4 }}>
              <button
                type="button"
                onClick={() => {
                  clearError();
                  const trimmedEmail = email.trim();
                  navigate(
                    trimmedEmail
                      ? `/forgot-password?email=${encodeURIComponent(trimmedEmail)}`
                      : '/forgot-password',
                  );
                }}
                style={{
                  background: 'none',
                  border: 0,
                  color: '#4F46E5',
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: 14,
                  fontWeight: 600,
                }}
              >
                Forgot password?
              </button>
            </div>
          )}
          {error && <div style={{ color: '#B91C1C', fontSize: 14, background: '#FEF2F2', padding: '10px 12px', borderRadius: 10 }}>{error}</div>}
          <button className="landing-btn" type="submit" disabled={isBusy} style={{ width: '100%', marginTop: 4, opacity: isBusy ? 0.7 : 1, cursor: isBusy ? 'not-allowed' : 'pointer' }}>
            {isBusy ? 'Please wait...' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
