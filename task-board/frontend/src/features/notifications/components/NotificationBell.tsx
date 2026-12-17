import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, CheckCheck, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Pagination } from '../../../components/ui/Pagination';
import { useAuthStore } from '../../auth/store/auth.store';
import { useNotificationsStore } from '../store/notifications.store';

function formatRelative(dateValue: string): string {
  const diffMs = Date.now() - new Date(dateValue).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/** Bell inbox + live Ably subscriber + quick link to personal notification settings. */
export function NotificationBell() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const {
    items,
    unreadCount,
    pagination,
    loading,
    ablyConnected,
    preferences,
    fetchNotifications,
    fetchPersonalPreferences,
    markAsRead,
    markAllAsRead,
    clearAllNotifications,
    connectRealtime,
    disconnectRealtime,
  } = useNotificationsStore();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!user?.id || !accessToken) {
      disconnectRealtime();
      return;
    }
    void fetchNotifications();
    void fetchPersonalPreferences();
    void connectRealtime(user.id);

    return () => {
      disconnectRealtime();
    };
  }, [
    user?.id,
    accessToken,
    fetchNotifications,
    fetchPersonalPreferences,
    connectRealtime,
    disconnectRealtime,
  ]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const dndActive = Boolean(preferences?.dnd.activeNow);

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8 }}>
      {dndActive && (
        <button
          type="button"
          className="chip"
          onClick={() => navigate('/settings/notifications')}
          title="Do Not Disturb is active — click to manage"
          style={{
            background: '#FEF3C7',
            borderColor: '#FDE68A',
            color: '#92400E',
            minHeight: 34,
            padding: '4px 10px',
            fontSize: 12,
          }}
        >
          <BellOff size={13} /> DND active
        </button>
      )}

      <button
        type="button"
        className="btn-ghost"
        aria-label="Open notifications"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          position: 'relative',
          minHeight: 38,
          width: 40,
          padding: 0,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            style={{
              position: 'absolute',
              top: 4,
              right: 4,
              minWidth: 16,
              height: 16,
              borderRadius: 999,
              padding: '0 4px',
              background: '#4F46E5',
              color: '#fff',
              fontSize: 10,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
        {ablyConnected && (
          <span
            title="Live updates connected via Ably"
            style={{
              position: 'absolute',
              bottom: 5,
              right: 5,
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: '#16A34A',
            }}
          />
        )}
      </button>

      <button
        type="button"
        className="btn-ghost"
        aria-label="Notification settings"
        onClick={() => navigate('/settings/notifications')}
        style={{
          minHeight: 38,
          padding: '0 12px',
          fontSize: 13,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Settings size={15} /> Notification settings
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications inbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: 'min(380px, calc(100vw - 32px))',
            background: '#fff',
            border: '1px solid #E7E5DF',
            borderRadius: 16,
            boxShadow: '0 18px 40px rgba(27, 29, 42, 0.16)',
            zIndex: 60,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid #E7E5DF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 14, color: '#1B1D2A' }}>Notifications</span>
              {ablyConnected && (
                <span className="pill" style={{ background: '#DCFCE7', color: '#166534' }}>
                  Live
                </span>
              )}
            </div>
            {items.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void markAllAsRead()}
                  style={{
                    border: 0,
                    background: 'none',
                    color: '#4F46E5',
                    fontSize: 12,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: 0,
                  }}
                >
                  <CheckCheck size={14} /> Mark all read
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void clearAllNotifications();
                    setOpen(false);
                  }}
                  style={{
                    border: 0,
                    background: 'none',
                    color: '#DC2626',
                    fontSize: 12,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: 0,
                    marginLeft: 10,
                  }}
                >
                  Clear all
                </button>
              </>
            )}
          </div>

          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            {items.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: '#6A6E85', fontSize: 13 }}>
                You are all caught up. No notifications yet.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.isRead) void markAsRead(item.id);
                    setOpen(false);
                    if (item.actionUrl) navigate(item.actionUrl);
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    border: 0,
                    borderBottom: '1px solid #F3F2EE',
                    background: item.isRead ? '#fff' : '#F8F8FE',
                    padding: '12px 14px',
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: item.isRead ? 500 : 700, fontSize: 13, color: '#1B1D2A' }}>
                      {item.title}
                    </span>
                    <span style={{ fontSize: 11, color: '#6A6E85', flexShrink: 0 }}>
                      {formatRelative(item.createdAt)}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#4A4E63', lineHeight: 1.4 }}>{item.message}</div>
                </button>
              ))
            )}
          </div>

          {pagination.totalPages > 1 && (
            <div style={{ padding: '8px 12px', borderTop: '1px solid #F3F2EE', background: '#fff' }}>
              <Pagination
                compact
                page={pagination.page}
                totalPages={pagination.totalPages}
                pageSize={pagination.limit}
                disabled={loading}
                onPageChange={(nextPage) => void fetchNotifications(nextPage, pagination.limit)}
              />
            </div>
          )}

          <div style={{ padding: '10px 14px', background: '#FAFAF8', borderTop: '1px solid #E7E5DF' }}>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/settings/notifications');
              }}
              style={{
                border: 0,
                background: 'none',
                color: '#4F46E5',
                fontSize: 12,
                fontWeight: 600,
                padding: 0,
              }}
            >
              Manage notification preferences & DND →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
