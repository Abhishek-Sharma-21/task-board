import { useNavigate } from 'react-router-dom';

export function LandingPage() {
  const navigate = useNavigate();
  const onOpenLogin = () => navigate('/login');

  return (
    <div style={{ background: '#F6F5F2', color: '#1B1D2A', minHeight: '100vh' }}>
      <header
        className="landing-w"
        style={{ display: 'flex', alignItems: 'center', gap: 32, paddingTop: 24, paddingBottom: 24 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: '#4F46E5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l4 4 10-10" />
            </svg>
          </div>
          <span style={{ fontWeight: 700, fontSize: 18 }}>TaskSpace</span>
        </div>
        <nav style={{ marginLeft: 'auto', display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="landing-btn landing-btn-o" onClick={onOpenLogin} style={{ minHeight: 44, padding: '0 20px', fontSize: 14 }}>
            Sign in
          </button>
        </nav>
      </header>

      <section className="landing-w" style={{ paddingTop: 72, paddingBottom: 96, maxWidth: 860 }}>
        <span className="landing-pill">Task management</span>
        <h1 className="landing-h" style={{ fontSize: 64, marginTop: 22, maxWidth: 760 }}>
          Organize work in <span className="landing-ac">one place.</span>
        </h1>
        <p style={{ fontSize: 18, lineHeight: 1.6, color: '#4A4E63', maxWidth: 560, margin: '24px 0 34px' }}>
          Create organizations, manage projects, and track tasks with a clear workflow.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="landing-btn" onClick={onOpenLogin}>Get started</button>
          <button className="landing-btn landing-btn-o" onClick={onOpenLogin}>Sign in</button>
        </div>
      </section>
    </div>
  );
}
