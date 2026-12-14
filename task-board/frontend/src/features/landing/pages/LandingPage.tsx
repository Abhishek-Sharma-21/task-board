import { useNavigate } from 'react-router-dom';
import { Bell, Calendar, CheckCircle2, FolderKanban, Layers, ShieldCheck, Sparkles, Users } from 'lucide-react';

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
        <nav style={{ marginLeft: 'auto', display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          <a href="#features" className="landing-nl">Features</a>
          <a href="#workflow" className="landing-nl">How it works</a>
          <button className="landing-btn landing-btn-o" onClick={onOpenLogin} style={{ minHeight: 42, padding: '0 18px', fontSize: 14 }}>
            Sign in
          </button>
        </nav>
      </header>

      {/* Hero */}
      <section className="landing-w" style={{ paddingTop: 56, paddingBottom: 56 }}>
        <span className="landing-pill">Personal &amp; Team Workspaces</span>
        <h1 className="landing-h" style={{ fontSize: 60, marginTop: 20, maxWidth: 740 }}>
          Organize work in <span className="landing-ac">one calm place.</span>
        </h1>
        <p style={{ fontSize: 18, lineHeight: 1.65, color: '#4A4E63', maxWidth: 600, margin: '22px 0 30px' }}>
          Run private projects inside <strong>My Space</strong> or collaborate across organizations with role-based permissions, Kanban boards, schedules, and real-time notifications.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="landing-btn" onClick={onOpenLogin}>Start free workspace</button>
          <button className="landing-btn landing-btn-o" onClick={onOpenLogin}>Sign in</button>
        </div>
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginTop: 24, fontSize: 13, color: '#6A6E85', fontWeight: 500 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color="#16A34A" /> Private My Space included
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color="#16A34A" /> Project-scoped collaborators
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color="#16A34A" /> Live Ably updates &amp; DND
          </span>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="landing-w" style={{ paddingTop: 24, paddingBottom: 64 }}>
        <div style={{ marginBottom: 28 }}>
          <span className="landing-pill">Built for focus &amp; clarity</span>
          <h2 className="landing-h" style={{ fontSize: 34, marginTop: 14 }}>
            Everything your team needs—without the clutter
          </h2>
          <p style={{ fontSize: 16, color: '#4A4E63', marginTop: 10, maxWidth: 620, lineHeight: 1.6 }}>
            Keep personal goals private while managing shared organization initiatives from one unified workspace.
          </p>
        </div>

        <div className="landing-g4">
          <div className="landing-cd">
            <div className="landing-ic" style={{ background: '#EEEDFB', color: '#4F46E5' }}>
              <Sparkles size={20} />
            </div>
            <h3>My Space &amp; Teams</h3>
            <p>
              Separate private projects and assigned organization tasks in your sidebar—never mix personal work into team boards.
            </p>
          </div>

          <div className="landing-cd">
            <div className="landing-ic" style={{ background: '#DBEAFE', color: '#1D4ED8' }}>
              <Layers size={20} />
            </div>
            <h3>Boards, Subtasks &amp; Dependencies</h3>
            <p>
              Organize tasks across To Do, In Progress, Review, and Done with automatic day estimates, labels, and blockers.
            </p>
          </div>

          <div className="landing-cd">
            <div className="landing-ic" style={{ background: '#CCFBF1', color: '#0F766E' }}>
              <Calendar size={20} />
            </div>
            <h3>Team &amp; Personal Calendar</h3>
            <p>
              Spot upcoming deadlines on an interactive month, week, or agenda view and track unscheduled backlog items.
            </p>
          </div>

          <div className="landing-cd">
            <div className="landing-ic" style={{ background: '#FEF3C7', color: '#B45309' }}>
              <Bell size={20} />
            </div>
            <h3>Smart Alerts &amp; DND</h3>
            <p>
              Real-time notifications keep everyone aligned, backed by organization policies and personal Do Not Disturb schedules.
            </p>
          </div>
        </div>
      </section>

      {/* Workflow Steps */}
      <section id="workflow" className="landing-w" style={{ paddingBottom: 80 }}>
        <div className="landing-g3">
          <div className="landing-cd">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Users size={18} color="#4F46E5" />
              <span style={{ fontSize: 12, fontWeight: 700, color: '#4F46E5', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                01 · Workspace Setup
              </span>
            </div>
            <h3>Start personal, scale to teams</h3>
            <p>
              Every account starts with a private My Space. Create or join an organization whenever your team is ready.
            </p>
          </div>

          <div className="landing-cd">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <FolderKanban size={18} color="#4F46E5" />
              <span style={{ fontSize: 12, fontWeight: 700, color: '#4F46E5', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                02 · Project Permissions
              </span>
            </div>
            <h3>Granular access control</h3>
            <p>
              Assign Managers, Admins, Members, or Viewers per project, or invite collaborators to a single private project.
            </p>
          </div>

          <div className="landing-cd">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={18} color="#4F46E5" />
              <span style={{ fontSize: 12, fontWeight: 700, color: '#4F46E5', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                03 · Unified Tracking
              </span>
            </div>
            <h3>Overall activity at a glance</h3>
            <p>
              Monitor overdue tasks, completion progress, and shared projects from one fast Overall Dashboard.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
