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
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 4,
      }}
    >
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
      <NotificationBell />
    </header>
  );
}
