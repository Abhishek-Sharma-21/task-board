import {
  AlertCircle,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  X,
} from 'lucide-react';
import type { AiConversationSummary } from '../types/ai.types';

interface AiRecentChatsProps {
  conversations: AiConversationSummary[];
  activeThreadId: string | null;
  switchingThreadId: string | null;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  open: boolean;
  disabled: boolean;
  onSelect: (threadId: string) => void;
  onNewChat: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onClose: () => void;
}

function dayStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function formatDay(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const diffDays = Math.round((dayStart(now) - dayStart(date)) / 86400000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';

  const options: Intl.DateTimeFormatOptions =
    date.getFullYear() === now.getFullYear()
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', year: 'numeric' };

  return date.toLocaleDateString('en-GB', options);
}

function RecentChatsSkeleton() {
  return (
    <div
      className="ai-recent-skeleton"
      role="status"
      aria-busy="true"
      aria-label="Loading recent chats"
    >
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="ai-recent-skeleton-row">
          <div className="skeleton ai-recent-sk-title" />
          <div className="skeleton ai-recent-sk-preview" />
          <div className="skeleton ai-recent-sk-meta" />
        </div>
      ))}
    </div>
  );
}

export function AiRecentChats({
  conversations,
  activeThreadId,
  switchingThreadId,
  loading,
  loadingMore,
  hasMore,
  error,
  open,
  disabled,
  onSelect,
  onNewChat,
  onLoadMore,
  onRetry,
  onClose,
}: AiRecentChatsProps) {
  const countLabel =
    loading && conversations.length === 0
      ? 'Loading...'
      : `${conversations.length} ${conversations.length === 1 ? 'chat' : 'chats'}`;
  const busy = disabled || Boolean(switchingThreadId);

  return (
    <aside
      id="ai-recent-panel"
      className={`ai-recent-panel${open ? ' is-open' : ''}`}
      aria-label="Recent chats"
    >
      <div className="ai-recent-head">
        <div className="ai-recent-heading">
          <h2>Recent Chats</h2>
          <span className="ai-recent-count">{countLabel}</span>
        </div>
        <button
          type="button"
          className="ai-recent-close"
          onClick={onClose}
          aria-label="Close recent chats"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        className="ai-new-chat-btn"
        onClick={onNewChat}
        disabled={disabled}
      >
        <Plus size={15} aria-hidden="true" />
        New chat
      </button>

      <div className="ai-recent-list">
        {loading && conversations.length === 0 ? (
          <RecentChatsSkeleton />
        ) : conversations.length === 0 && !error ? (
          <div className="ai-recent-empty">
            <span className="ai-recent-empty-icon" aria-hidden="true">
              <MessageSquare size={20} />
            </span>
            <strong>No recent chats</strong>
            <span>Start a new conversation and it will show up here.</span>
          </div>
        ) : (
          <>
            {error && (
              <div className="ai-recent-error" role="alert">
                <AlertCircle size={14} aria-hidden="true" />
                <span>{error}</span>
                <button type="button" onClick={onRetry}>
                  Retry
                </button>
              </div>
            )}

            {conversations.map((conversation) => {
              const isActive = conversation.threadId === activeThreadId;
              const isEnded = Boolean(conversation.endedAt);
              const isSwitching =
                conversation.threadId === switchingThreadId;
              const metaDay = formatDay(
                isEnded
                  ? (conversation.endedAt ?? conversation.lastActiveAt)
                  : conversation.lastActiveAt,
              );

              return (
                <button
                  key={conversation.threadId}
                  type="button"
                  className={`ai-recent-item${isActive ? ' is-active' : ''}${
                    isEnded ? ' is-ended' : ''
                  }`}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => onSelect(conversation.threadId)}
                  disabled={busy}
                >
                  <span className="ai-recent-item-top">
                    <span className="ai-recent-item-title">
                      {conversation.title}
                    </span>
                    {isSwitching ? (
                      <Loader2
                        size={14}
                        className="ai-spin ai-recent-item-spinner"
                        aria-label="Opening chat"
                      />
                    ) : isEnded ? (
                      <span className="ai-recent-ended-pill">
                        <Lock size={10} aria-hidden="true" />
                        Ended
                      </span>
                    ) : null}
                  </span>
                  <span className="ai-recent-item-preview">
                    {conversation.preview || 'No messages yet'}
                  </span>
                  <span className="ai-recent-item-meta">
                    {!isEnded && (
                      <span
                        className="ai-recent-active-dot"
                        aria-hidden="true"
                      />
                    )}
                    {isEnded ? `${metaDay} · Read only` : `Active · ${metaDay}`}
                  </span>
                </button>
              );
            })}

            {hasMore && (
              <button
                type="button"
                className="ai-recent-more"
                onClick={onLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <Loader2 size={13} className="ai-spin" aria-hidden="true" />
                ) : null}
                {loadingMore ? 'Loading...' : 'Load more'}
              </button>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
