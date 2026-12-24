import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  LayoutGrid,
  Mail,
  Plus,
  Settings,
  Share2,
  SlidersHorizontal,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { SidebarNavSkeleton } from '../ui/Skeleton';
import { useAiStore } from '../../features/ai/store/ai.store';
import { useAuthStore } from '../../features/auth/store/auth.store';
import { useNotificationsStore } from '../../features/notifications/store/notifications.store';
import { useOrganizationStore } from '../../features/organizations/store/organization.store';

function DisabledNavItem({
  icon,
  label,
  title = 'Join or create an organization to enable this section',
}: {
  icon: React.ReactNode;
  label: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      className="nav"
      disabled
      aria-disabled="true"
      title={title}
      style={{ opacity: 0.45, cursor: 'not-allowed', color: '#6A6E85' }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

interface SidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ mobileOpen = false, onClose }: SidebarProps = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const previousLocationKey = useRef(location.key);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const {
    personalWorkspace,
    memberships,
    selectedOrganizationId,
    loading,
    creating,
    error,
    fetchWorkspaces,
    createOrganization,
    setSelectedOrganizationId,
    clearError,
  } = useOrganizationStore();

  const [loggingOut, setLoggingOut] = useState(false);
  const [orgExpanded, setOrgExpanded] = useState(false);
  const [personalExpanded, setPersonalExpanded] = useState(false);
  const [managementExpanded, setManagementExpanded] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');

  useEffect(() => {
    void fetchWorkspaces();
  }, [fetchWorkspaces]);

  useEffect(() => {
    if (previousLocationKey.current === location.key) return;

    previousLocationKey.current = location.key;
    if (mobileOpen) onClose?.();
  }, [location.key, mobileOpen, onClose]);

  const activeMembership =
    memberships.find((m) => m.organization.id === selectedOrganizationId) ?? memberships[0] ?? null;
  const activeOrgId = activeMembership?.organization.id ?? null;
  const hasOrg = Boolean(activeOrgId);

  const searchParams = new URLSearchParams(location.search);
  const orgSectionParam = searchParams.get('section');
  const isOnActiveOrgPage = Boolean(activeOrgId && location.pathname === `/organizations/${activeOrgId}`);
  const isMembersActive = isOnActiveOrgPage && orgSectionParam !== 'settings';

  function openCreate() {
    clearError();
    setNewName('');
    setNewDescription('');
    setShowCreate(true);
  }

  function closeCreate() {
    if (creating) return;
    setShowCreate(false);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    clearError();
    const created = await createOrganization({
      name,
      description: newDescription.trim() || undefined,
    });
    if (created) {
      setNewName('');
      setNewDescription('');
      setShowCreate(false);
      navigate(`/organizations/${created.organization.id}`);
    }
  }

  return (
    <aside
      id="app-sidebar"
      className={`side${mobileOpen ? ' is-mobile-open' : ''}`}
      aria-label="Main navigation"
    >
      <div className="brand">
        <span className="brand-mark">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12l4 4 10-10" />
          </svg>
        </span>
        TaskSpace
        <button
          type="button"
          className="mobile-sidebar-close"
          aria-label="Close navigation menu"
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/dashboard">
        <Activity size={16} />
        <span>Overall Dashboard</span>
      </NavLink>

      <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/ai">
        <Sparkles size={16} />
        <span>AI Assistant</span>
      </NavLink>

      {/* Organization Area */}
      <div style={{ display: 'grid', gap: 4 }}>
        <button
          type="button"
          onClick={() => setOrgExpanded((v) => !v)}
          aria-expanded={orgExpanded}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'none',
            border: 0,
            width: '100%',
            padding: '12px 10px 4px',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '.08em',
            textTransform: 'uppercase',
            color: '#6A6E85',
            cursor: 'pointer',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Building2 size={13} />
            Organization
          </span>
          {orgExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {orgExpanded && (
          <div style={{ display: 'grid', gap: 2 }}>
            {loading && !hasOrg && !personalWorkspace ? (
              <SidebarNavSkeleton count={6} showTrailingPill={false} />
            ) : hasOrg && activeOrgId ? (
              <>
                <div style={{ padding: '4px 6px 6px' }}>
                  <select
                    aria-label="Active organization"
                    value={activeOrgId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedOrganizationId(nextId);
                      if (location.pathname.startsWith('/organizations/')) {
                        navigate(`/organizations/${nextId}${location.search}`);
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 9,
                      border: '1px solid #DDDBD3',
                      background: '#F6F5F2',
                      fontSize: 13,
                      fontWeight: 600,
                      color: '#1B1D2A',
                    }}
                  >
                    {memberships.map((m) => (
                      <option key={m.organization.id} value={m.organization.id}>
                        {m.organization.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/board">
                  <LayoutGrid size={16} />
                  <span>Overview</span>
                </NavLink>
                <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/projects">
                  <FolderKanban size={16} />
                  <span>Projects</span>
                </NavLink>
                <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/tasks">
                  <CheckSquare size={16} />
                  <span>My Tasks</span>
                </NavLink>
                <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/calendar">
                  <Calendar size={16} />
                  <span>Calendar</span>
                </NavLink>
                <NavLink
                  className={() => `nav ${isMembersActive ? 'on' : ''}`}
                  to={`/organizations/${activeOrgId}?section=members`}
                >
                  <Users size={16} />
                  <span>Members</span>
                </NavLink>
                <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/invitations">
                  <Mail size={16} />
                  <span>Invitations</span>
                </NavLink>
              </>
            ) : (
              <>
                <div
                  style={{
                    fontSize: 12,
                    color: '#6A6E85',
                    padding: '4px 10px 6px',
                  }}
                >
                  Join or create an organization
                </div>
                <DisabledNavItem icon={<LayoutGrid size={16} />} label="Overview" />
                <DisabledNavItem icon={<FolderKanban size={16} />} label="Projects" />
                <DisabledNavItem icon={<CheckSquare size={16} />} label="My Tasks" />
                <DisabledNavItem icon={<Calendar size={16} />} label="Calendar" />
                <DisabledNavItem icon={<Users size={16} />} label="Members" />
                <DisabledNavItem icon={<Mail size={16} />} label="Invitations" />
              </>
            )}

            <button
              type="button"
              className="nav"
              style={{ color: '#3B36C4' }}
              onClick={openCreate}
            >
              <Plus size={16} />
              <span>Create organization</span>
            </button>
          </div>
        )}
      </div>

      {/* Personal Area */}
      <div style={{ display: 'grid', gap: 4 }}>
        <button
          type="button"
          onClick={() => setPersonalExpanded((v) => !v)}
          aria-expanded={personalExpanded}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'none',
            border: 0,
            width: '100%',
            padding: '14px 10px 4px',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '.08em',
            textTransform: 'uppercase',
            color: '#6A6E85',
            cursor: 'pointer',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <User size={13} />
            Personal
          </span>
          {personalExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {personalExpanded && (
          <div style={{ display: 'grid', gap: 2 }}>
            <NavLink className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} to="/my-space">
              <Sparkles size={16} />
              <span>My Space</span>
              <b>Private</b>
            </NavLink>
            <NavLink
              className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
              to="/personal/projects"
            >
              <FolderKanban size={16} />
              <span>Personal Projects</span>
            </NavLink>
            <NavLink
              className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
              to="/personal/tasks"
            >
              <CheckSquare size={16} />
              <span>Personal Tasks</span>
            </NavLink>
            <NavLink
              className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
              to="/personal/calendar"
            >
              <Calendar size={16} />
              <span>Personal Calendar</span>
            </NavLink>
            <NavLink
              className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
              to="/shared-with-me"
            >
              <Share2 size={16} />
              <span>Shared with me</span>
            </NavLink>
          </div>
        )}
      </div>

      {/* Central Management Area */}
      <div style={{ display: 'grid', gap: 4 }}>
        <button
          type="button"
          onClick={() => setManagementExpanded((v) => !v)}
          aria-expanded={managementExpanded}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'none',
            border: 0,
            width: '100%',
            padding: '14px 10px 4px',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '.08em',
            textTransform: 'uppercase',
            color: '#6A6E85',
            cursor: 'pointer',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <SlidersHorizontal size={13} />
            Management
          </span>
          {managementExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {managementExpanded && (
          <div style={{ display: 'grid', gap: 2 }}>
            <NavLink
              className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
              to="/settings/notifications"
            >
              <Bell size={16} />
              <span>Notifications</span>
            </NavLink>
            <NavLink
              className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
              to="/settings"
              end
            >
              <Settings size={16} />
              <span>Settings</span>
            </NavLink>
          </div>
        )}
      </div>

      {/* Account Footer */}
      <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid #E7E5E0' }}>
        {user && (
          <div style={{ fontSize: 13, color: '#4A4E63', padding: '0 10px', marginBottom: 8 }}>
            {user.name}
          </div>
        )}
        <button
          className="nav"
          disabled={loggingOut}
          style={{
            width: '100%',
            color: '#B91C1C',
            opacity: loggingOut ? 0.7 : 1,
            cursor: loggingOut ? 'not-allowed' : 'pointer',
          }}
          onClick={async () => {
            if (loggingOut) return;
            setLoggingOut(true);
            try {
              await logout();
              useAiStore.getState().reset();
              useNotificationsStore.getState().reset();
              useOrganizationStore.getState().reset();
              navigate('/login', { replace: true });
            } finally {
              setLoggingOut(false);
            }
          }}
        >
          {loggingOut ? 'Logging out...' : 'Logout'}
        </button>
      </div>

      <Modal open={showCreate} title="Create organization" onClose={closeCreate}>
        <form onSubmit={handleCreate} style={{ display: 'grid', gap: 14 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Name</span>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Organization name"
              required
              minLength={2}
              maxLength={100}
              autoFocus
              style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>
              Description (optional)
            </span>
            <textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="What does this team work on?"
              maxLength={500}
              rows={3}
              style={{
                border: '1px solid #DDDBD3',
                borderRadius: 10,
                padding: '10px 12px',
                fontSize: 14,
                resize: 'vertical',
              }}
            />
          </label>
          {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn-ghost"
              onClick={closeCreate}
              disabled={creating}
              style={{ minHeight: 38, padding: '0 14px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={creating || newName.trim().length < 2}
              style={{ minHeight: 38, padding: '0 14px', opacity: creating ? 0.7 : 1 }}
            >
              {creating ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>
    </aside>
  );
}
