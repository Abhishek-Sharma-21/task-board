import { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import login3dImg from '../../../assets/images/login-3d.webp';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { AuthSplashScreen } from '../components/AuthSplashScreen';
import { useAuthStore } from '../store/auth.store';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const onSuccess = () => {
    const from = (
      location.state as
        | { from?: { pathname?: string; search?: string; hash?: string } }
        | null
    )?.from;
    const destination = from
      ? `${from.pathname ?? '/dashboard'}${from.search ?? ''}${from.hash ?? ''}`
      : '/dashboard';
    navigate(destination, { replace: true });
  };
  const onBack = () => navigate('/');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { login, register, loading, error, clearError, setWorkspacePreparing } = useAuthStore();
  const isBusy = loading || submitting;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    if (mode === 'signup' && password !== confirmPassword) return;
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
    <div className="tb-auth-page">
      <div className="tb-auth-split">
        {/* Left 3D Visual Panel */}
        <aside className="tb-auth-visual" aria-label="TaskBoard overview">
          <a href="/" className="tb-logo" onClick={(e) => { e.preventDefault(); onBack(); }}>
            <span className="tb-logo-mark" aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12l4 4 10-10" />
              </svg>
            </span>
            <span>TaskBoard</span>
          </a>

          <div className="tb-auth-visual-media">
            <img
              src={login3dImg}
              alt="3D illustration of TaskBoard workspace checklist, security padlock, and calendar"
              className="tb-auth-visual-img"
            />
          </div>

          <div className="tb-auth-visual-copy">
            <h2>Your calm space to move work forward.</h2>
            <p>
              Organize private projects inside <strong>My Space</strong> or collaborate across
              teams with real-time boards and schedules.
            </p>
            <div className="tb-auth-visual-pills">
              <span className="tb-auth-visual-pill">
                <CheckCircle2 size={13} color="#16A34A" /> Secure OTP reset
              </span>
              <span className="tb-auth-visual-pill">
                <CheckCircle2 size={13} color="#16A34A" /> Kanban &amp; Calendar
              </span>
              <span className="tb-auth-visual-pill">
                <CheckCircle2 size={13} color="#16A34A" /> Team roles
              </span>
            </div>
          </div>
        </aside>

        {/* Right Form Panel */}
        <main className="tb-auth-form-pane">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <button
              type="button"
              onClick={onBack}
              style={{
                background: 'none',
                border: 0,
                color: '#5E4AE8',
                cursor: 'pointer',
                padding: 0,
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              ← Back
            </button>
            <span className="tb-logo tb-auth-mobile-logo" style={{ fontSize: 16 }}>
              <span className="tb-logo-mark" style={{ width: 28, height: 28, borderRadius: 8 }} aria-hidden="true">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12l4 4 10-10" />
                </svg>
              </span>
              <span>TaskBoard</span>
            </span>
          </div>

          <h1
            style={{
              margin: '0 0 6px',
              fontSize: 32,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: '-0.035em',
              color: '#181A2C',
            }}
          >
            {mode === 'signup' ? 'Create account' : 'Welcome back'}
          </h1>
          <p style={{ margin: '0 0 22px', color: '#5A5E7A', fontSize: 14.5, lineHeight: 1.5 }}>
            {mode === 'signup'
              ? 'Start organizing your work in TaskBoard.'
              : 'Sign in to continue to TaskBoard.'}
          </p>

          <div className="tb-auth-toggle" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              disabled={isBusy}
              onClick={() => { setMode('signin'); clearError(); }}
              className={`tb-auth-toggle-btn${mode === 'signin' ? ' is-active' : ''}`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              disabled={isBusy}
              onClick={() => { setMode('signup'); clearError(); }}
              className={`tb-auth-toggle-btn${mode === 'signup' ? ' is-active' : ''}`}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            {mode === 'signup' && (
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: '#2E314A' }}>Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                  minLength={2}
                  autoComplete="name"
                  className="tb-auth-input"
                />
              </label>
            )}
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#2E314A' }}>Email</span>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                type="email"
                required
                autoComplete="email"
                className="tb-auth-input"
              />
            </label>
            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#2E314A' }}>Password</span>
              <div style={{ position: 'relative' }}>
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="tb-auth-input"
                  style={{ paddingRight: 44 }}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 0,
                    color: '#6C708C',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              {mode === 'signup' && (
                <div style={{ marginTop: 8, color: '#B91C1C', fontSize: 12 }}>
                  {password.length > 0 && password.length < 8 ? 'Password must be at least 8 characters' : ''}
                </div>
              )}
            </label>

            {mode === 'signup' && (
              <label style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: '#2E314A' }}>Confirm Password</span>
                <div style={{ position: 'relative' }}>
                  <input
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="confirm-password"
                    className="tb-auth-input"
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
                      color: '#6C708C',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    {showConfirmPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
                {password.length > 0 && password.length >= 8 && confirmPassword.length > 0 && password !== confirmPassword && (
                  <span style={{ color: '#B91C1C', fontSize: 12, marginTop: 4 }}>Passwords do not match</span>
                )}
              </label>
            )}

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
                    color: '#5E4AE8',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  color: '#B91C1C',
                  fontSize: 13.5,
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  padding: '10px 12px',
                  borderRadius: 10,
                }}
              >
                {error}
              </div>
            )}

            <button
              className="landing-btn"
              type="submit"
              disabled={isBusy}
              style={{
                width: '100%',
                marginTop: 4,
                opacity: isBusy ? 0.7 : 1,
                cursor: isBusy ? 'not-allowed' : 'pointer',
              }}
            >
              {isBusy ? 'Please wait...' : mode === 'signup' ? 'Create account' : 'Sign in'}
              {!isBusy && <ArrowRight size={16} />}
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}