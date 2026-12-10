import { useEffect, useState } from 'react';

export type AuthSplashMode = 'signin' | 'signup' | 'workspace';

interface AuthSplashScreenProps {
  mode: AuthSplashMode;
  userName?: string;
}

const MESSAGES_BY_MODE: Record<AuthSplashMode, string[]> = {
  signin: [
    'Verifying your credentials…',
    'Unlocking your workspace…',
    'Syncing boards and tasks…',
  ],
  signup: [
    'Creating your TaskSpace account…',
    'Preparing your verification code…',
    'Almost ready to verify…',
  ],
  workspace: [
    'Loading your organizations…',
    'Preparing your workspace…',
    'Just a moment…',
  ],
};

const TIPS = [
  'Tip: Drag cards across columns to update task progress instantly.',
  'Tip: Pin up to three favorite boards per project for quick switching.',
  'Tip: Filter tasks by priority or assignee from the board toolbar.',
];

/** Branded splash screen shown immediately after login/signup submit so users never stare at a frozen form. */
export function AuthSplashScreen({ mode, userName }: AuthSplashScreenProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const messages = MESSAGES_BY_MODE[mode];

  useEffect(() => {
    setStepIndex(0);
    const id = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % messages.length);
    }, 1200);
    return () => window.clearInterval(id);
  }, [mode, messages.length]);

  const heading =
    mode === 'signup'
      ? 'Setting up your account'
      : userName
        ? `Welcome back, ${userName}`
        : 'Welcome back';

  const statusText = messages[stepIndex];
  const tipText = TIPS[stepIndex % TIPS.length];

  return (
    <div
      className="splash-screen"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={heading}
    >
      <div className="splash-card">
        <div className="splash-mark" aria-hidden="true">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12l4 4 10-10" />
          </svg>
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#4F46E5' }}>
            TaskSpace
          </div>
          <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.2, letterSpacing: '-0.02em', color: '#1B1D2A' }}>
            {heading}
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: '#4A4E63', minHeight: 21 }}>
            {statusText}
          </p>
        </div>

        <div className="splash-bar" aria-hidden="true">
          <div className="splash-bar-fill" />
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }} aria-hidden="true">
          {messages.map((_, idx) => (
            <span
              key={idx}
              style={{
                width: idx === stepIndex ? 20 : 7,
                height: 7,
                borderRadius: 999,
                background: idx === stepIndex ? '#4F46E5' : '#DDDBD3',
                transition: 'width 0.25s ease, background-color 0.25s ease',
              }}
            />
          ))}
        </div>

        <div style={{ fontSize: 12, color: '#6A6E85', paddingTop: 4 }}>
          {tipText}
        </div>
      </div>
    </div>
  );
}
