import { NotificationBell } from '../../features/notifications/components/NotificationBell';

export function Header() {
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingBottom: 4,
      }}
    >
      <NotificationBell />
    </header>
  );
}
