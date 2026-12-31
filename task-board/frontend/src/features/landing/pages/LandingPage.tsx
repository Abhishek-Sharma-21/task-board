import { Fragment } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import heroDashboardImg from '../../../assets/images/hero-dashboard.webp';
import ctaRocketImg from '../../../assets/images/cta-rocket.webp';
import iconProjectsImg from '../../../assets/images/icon-projects.webp';
import iconTeamImg from '../../../assets/images/icon-team.webp';
import iconCalendarImg from '../../../assets/images/icon-calendar.webp';
import iconBellImg from '../../../assets/images/icon-bell.webp';
import iconAiImg from '../../../assets/images/icon-ai.webp';
import iconUserImg from '../../../assets/images/icon-user.webp';
import iconCheckImg from '../../../assets/images/icon-check.webp';

const FEATURES = [
  {
    title: 'Projects & Boards',
    description: 'Organize work with flexible boards.',
    icon: iconProjectsImg,
    alt: '3D purple folder icon',
  },
  {
    title: 'Team Collaboration',
    description: 'Work together with role-based access.',
    icon: iconTeamImg,
    alt: '3D blue team icon',
  },
  {
    title: 'Schedules & Planning',
    description: 'Keep deadlines and priorities visible.',
    icon: iconCalendarImg,
    alt: '3D mint calendar icon',
  },
  {
    title: 'Smart Notifications',
    description: 'Stay updated without unnecessary noise.',
    icon: iconBellImg,
    alt: '3D amber bell icon',
  },
  {
    title: 'TaskBoard AI',
    description: 'Get insights, plan your day and more.',
    icon: iconAiImg,
    alt: '3D violet AI chip icon',
  },
] as const;

const STEPS = [
  {
    number: 1,
    title: 'Create Your Workspace',
    description: 'Sign up and set up your personal or team workspace.',
    icon: iconUserImg,
    alt: '3D purple user avatar icon',
  },
  {
    number: 2,
    title: 'Organize Projects',
    description: 'Create projects and add your tasks.',
    icon: iconProjectsImg,
    alt: '3D purple folder icon',
  },
  {
    number: 3,
    title: 'Collaborate & Achieve',
    description: 'Work together and get more done.',
    icon: iconCheckImg,
    alt: '3D purple checkmark badge icon',
  },
] as const;

export function LandingPage() {
  const navigate = useNavigate();
  const onOpenLogin = () => navigate('/login');

  return (
    <div className="tb-landing">
      {/* Ambient decorative silk waves */}
      <svg
        className="tb-landing-wave"
        aria-hidden="true"
        viewBox="0 0 1440 460"
        fill="none"
        preserveAspectRatio="none"
        style={{ top: 0, right: 0, width: '100%', height: 460 }}
      >
        <defs>
          <linearGradient id="tbWaveTopRight" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D7CEFF" stopOpacity="0.16" />
            <stop offset="55%" stopColor="#A999FF" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#7A63F5" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id="tbWaveTopLeft" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#DCD4FF" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M780 0H1440V390C1320 430 1200 320 1070 290C930 258 845 140 780 0Z"
          fill="url(#tbWaveTopRight)"
        />
        <path
          d="M0 0H420C330 120 190 165 0 280V0Z"
          fill="url(#tbWaveTopLeft)"
        />
        <path
          d="M900 0C980 125 1135 200 1440 165V0H900Z"
          fill="#FFFFFF"
          fillOpacity="0.22"
        />
      </svg>

      <svg
        className="tb-landing-wave"
        aria-hidden="true"
        viewBox="0 0 1440 320"
        fill="none"
        preserveAspectRatio="none"
        style={{ bottom: 0, left: 0, width: '100%', height: 320 }}
      >
        <defs>
          <linearGradient id="tbWaveBottom" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#DCD4FF" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#F3F0FF" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#CFC3FF" stopOpacity="0.5" />
          </linearGradient>
        </defs>
        <path
          d="M0 160C220 90 410 240 690 215C980 190 1190 70 1440 135V320H0V160Z"
          fill="url(#tbWaveBottom)"
        />
      </svg>

      <div className="tb-landing-inner">
        {/* Header */}
        <header className="landing-w tb-header">
          <a href="/" className="tb-logo">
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

          <nav className="tb-nav" aria-label="Primary">
            <a href="#features" className="landing-nl">Features</a>
            <a href="#workflow" className="landing-nl">How it works</a>
            <Link to="/contact" className="landing-nl">Contact</Link>
          </nav>

          <button
            type="button"
            className="landing-btn landing-btn-o"
            onClick={onOpenLogin}
            style={{ minHeight: 40, padding: '0 20px', fontSize: 13.5 }}
          >
            Sign in
          </button>
        </header>

        {/* Hero */}
        <section className="landing-w tb-hero">
          <div className="tb-hero-copy">
            <span className="landing-pill">Personal &amp; Team Workspaces</span>
            <h1
              className="landing-h"
              style={{ fontSize: 'clamp(42px, 4.9vw, 62px)', marginTop: 18, maxWidth: 520 }}
            >
              Organize work in{' '}
              <span className="landing-ac">one calm place.</span>
            </h1>
            <p
              style={{
                fontSize: 15.5,
                lineHeight: 1.65,
                color: '#464A66',
                maxWidth: 480,
                margin: '18px 0 26px',
              }}
            >
              Run private projects inside <strong>My Space</strong> or collaborate across
              organizations with role-based permissions, Kanban boards, schedules, and
              real-time notifications.
            </p>

            <div className="tb-hero-actions">
              <button type="button" className="landing-btn" onClick={onOpenLogin}>
                Start free workspace <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="landing-btn landing-btn-o"
                onClick={onOpenLogin}
              >
                Sign in
              </button>
            </div>

            <div className="tb-trust-row">
              <span className="tb-avatar-stack" aria-hidden="true">
                <span className="tb-avatar-dot" style={{ background: '#5E4AE8' }}>A</span>
                <span className="tb-avatar-dot" style={{ background: '#3B82F6' }}>R</span>
                <span className="tb-avatar-dot" style={{ background: '#10B981' }}>S</span>
                <span className="tb-avatar-dot" style={{ background: '#F59E0B' }}>K</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle2 size={15} color="#16A34A" /> Project-scoped collaborators
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle2 size={15} color="#16A34A" /> Live activity updates &amp; DND
              </span>
            </div>
          </div>

          <div className="tb-hero-visual">
            <img
              src={heroDashboardImg}
              alt="TaskBoard 3D dashboard preview showing tasks, progress metrics, and upcoming schedule"
              className="tb-hero-img"
            />
          </div>
        </section>

        {/* Powerful Features */}
        <section id="features" className="landing-w tb-features-section">
          <div className="tb-section-head">
            <span className="landing-pill">Powerful Features</span>
            <h2
              className="landing-h"
              style={{ fontSize: 'clamp(28px, 3vw, 36px)', marginTop: 12 }}
            >
              Everything you need to{' '}
              <span className="landing-ac">move work forward.</span>
            </h2>
            <p
              style={{
                fontSize: 15,
                color: '#575B78',
                margin: '10px 0 0',
                lineHeight: 1.55,
              }}
            >
              A connected workspace for personal productivity and team collaboration.
            </p>
          </div>

          <div className="landing-g5">
            {FEATURES.map((feature) => (
              <button
                key={feature.title}
                type="button"
                className="tb-feat-card"
                onClick={onOpenLogin}
              >
                <span className="tb-feat-icon-wrap">
                  <img
                    src={feature.icon}
                    alt={feature.alt}
                    className="tb-feat-icon"
                  />
                </span>
                <span className="tb-feat-copy">
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </span>
                <span className="tb-feat-arrow" aria-hidden="true">
                  <ArrowRight size={13} />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="landing-w tb-steps-section">
          <div className="tb-section-head" style={{ marginBottom: 28 }}>
            <span className="landing-pill">How It Works</span>
            <h2
              className="landing-h"
              style={{ fontSize: 'clamp(26px, 2.8vw, 34px)', marginTop: 12 }}
            >
              Get started in just a few steps
            </h2>
          </div>

          <div className="tb-steps-row">
            {STEPS.map((step, index) => (
              <Fragment key={step.number}>
                <div className="tb-step">
                  <div className="tb-step-tile">
                    <img
                      src={step.icon}
                      alt={step.alt}
                      className="tb-step-icon"
                    />
                  </div>
                  <div>
                    <div className="tb-step-title-row">
                      <span className="tb-step-num">{step.number}</span>
                      <h3>{step.title}</h3>
                    </div>
                    <p>{step.description}</p>
                  </div>
                </div>
                {index < STEPS.length - 1 && (
                  <span className="tb-step-connector" aria-hidden="true">
                    <ArrowRight size={22} />
                  </span>
                )}
              </Fragment>
            ))}
          </div>
        </section>

        {/* Bottom Rocket CTA Banner */}
        <section id="cta" className="landing-w tb-cta-wrap">
          <div className="tb-cta-banner">
            <img
              src={ctaRocketImg}
              alt="3D TaskBoard rocket launching through soft clouds"
              className="tb-cta-rocket"
            />
            <div className="tb-cta-copy">
              <h2>Ready to boost your productivity?</h2>
              <p>Start organizing personal and team work together in TaskBoard.</p>
            </div>
            <button type="button" className="tb-cta-btn" onClick={onOpenLogin}>
              Start for free <ArrowRight size={16} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
