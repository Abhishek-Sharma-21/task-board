import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../features/auth/store/auth.store';
import { OrganizationSidebarSection } from '../../features/organizations/components/OrganizationSidebarSection';
import { ProjectSidebarSection } from '../../features/projects/components/ProjectSidebarSection';

function Icon({ children }: { children: React.ReactNode }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{children}</svg>;
}

export function Sidebar() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [loggingOut, setLoggingOut] = useState(false);

  return (
    <aside className="side">
      <div className="brand">
        <span className="brand-mark">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10"/></svg>
        </span>
        TaskSpace
      </div>
      <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/board">
        <Icon><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></Icon>
        All tasks
      </NavLink>
      <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/invitations">
        <Icon><path d="M4 6h16v12H4z"/><path d="M22 6l-10 7L2 6"/></Icon>
        Invitations
      </NavLink>

      <OrganizationSidebarSection />
      <ProjectSidebarSection />

      <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid #E7E5E0' }}>
        {user && <div style={{ fontSize: 13, color: '#4A4E63', padding: '0 10px', marginBottom: 8 }}>{user.name}</div>}
        <button
          className="nav"
          disabled={loggingOut}
          style={{ width: '100%', color: '#B91C1C', opacity: loggingOut ? 0.7 : 1, cursor: loggingOut ? 'not-allowed' : 'pointer' }}
          onClick={async () => {
            if (loggingOut) return;
            setLoggingOut(true);
            try {
              await logout();
              navigate('/login', { replace: true });
            } finally {
              setLoggingOut(false);
            }
          }}
        >
          {loggingOut ? 'Logging out...' : 'Logout'}
        </button>
      </div>
    </aside>
  );
}
