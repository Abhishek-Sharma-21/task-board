import { Menu } from 'lucide-react';
import { NotificationBell } from '../../features/notifications/components/NotificationBell';

export function Header({
  mobileMenuOpen,
  onMenuClick,
}: {
  mobileMenuOpen: boolean;
  onMenuClick: () => void;
}) {
  return (
    <header className="tb-app-header">
      <button
        type="button"
        className="mobile-menu-toggle"
        aria-label="Open navigation menu"
        aria-controls="app-sidebar"
        aria-expanded={mobileMenuOpen}
        onClick={onMenuClick}
      >
        <Menu size={20} aria-hidden="true" />
      </button>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
        <NotificationBell />
      </div>
    </header>
  );
}
