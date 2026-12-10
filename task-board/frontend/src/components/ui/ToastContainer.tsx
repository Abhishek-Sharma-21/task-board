import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore, type ToastVariant } from '../../store/toast.store';

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; iconBg: string; iconColor: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    border: '#BBF7D0',
    iconBg: '#DCFCE7',
    iconColor: '#15803D',
    Icon: CheckCircle2,
  },
  error: {
    border: '#FECACA',
    iconBg: '#FEE2E2',
    iconColor: '#B91C1C',
    Icon: AlertCircle,
  },
  warning: {
    border: '#FDE68A',
    iconBg: '#FEF3C7',
    iconColor: '#B45309',
    Icon: AlertTriangle,
  },
  info: {
    border: '#C7D2FE',
    iconBg: '#EEEDFB',
    iconColor: '#4F46E5',
    Icon: Info,
  },
};

/** Global toast stack mounted at the app root for instant action and rollback feedback. */
export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-viewport" aria-label="Notifications">
      {toasts.map((item) => {
        const style = VARIANT_STYLES[item.variant];
        const { Icon } = style;
        const isAlert = item.variant === 'error' || item.variant === 'warning';
        return (
          <div
            key={item.id}
            className="toast-item"
            role={isAlert ? 'alert' : 'status'}
            aria-live={isAlert ? 'assertive' : 'polite'}
            style={{ borderColor: style.border }}
          >
            <div
              aria-hidden="true"
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: style.iconBg,
                color: style.iconColor,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon size={16} />
            </div>

            <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#1B1D2A', lineHeight: 1.35 }}>
                {item.title}
              </div>
              {item.description && (
                <div style={{ fontSize: 12, color: '#4A4E63', lineHeight: 1.4, wordBreak: 'break-word' }}>
                  {item.description}
                </div>
              )}
            </div>

            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(item.id)}
              style={{
                border: 0,
                background: 'transparent',
                color: '#6A6E85',
                width: 24,
                height: 24,
                borderRadius: 6,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
