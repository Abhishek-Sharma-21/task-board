import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2, MessageSquare, Plus, Trash2, X } from 'lucide-react';
import type { AiConversationSummary } from '../types/ai.types';

interface AiRecentChatsProps {
  conversations: AiConversationSummary[];
  activeThreadId: string | null;
  switchingThreadId: string | null;
  loading: boolean;
  loadingMore: boolean;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  pageNumber: number;
  error: string | null;
  deletingConversationId: string | null;
  open: boolean;
  disabled: boolean;
  onSelect: (threadId: string) => void;
  onDelete: (threadId: string) => Promise<void>;
  onNewChat: () => void;
  onPreviousPage: () => void;
  onNextPage: () => void;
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
  hasPreviousPage,
  hasNextPage,
  pageNumber,
  error,
  deletingConversationId,
  open,
  disabled,
  onSelect,
  onDelete,
  onNewChat,
  onPreviousPage,
  onNextPage,
  onRetry,
  onClose,
}: AiRecentChatsProps) {
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AiConversationSummary | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const countLabel =
    loading && conversations.length === 0
      ? 'Loading...'
      : `${conversations.length} ${conversations.length === 1 ? 'chat' : 'chats'}`;
  const busy = disabled || Boolean(switchingThreadId) || Boolean(deletingConversationId);

  function requestDelete(conversation: AiConversationSummary) {
    setDeleteError(null);
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPendingDelete(conversation);
  }

  function closeDeleteDialog() {
    setDeleteError(null);
    setPendingDelete(null);
    window.requestAnimationFrame(() => previousFocusRef.current?.focus());
  }

  async function confirmDelete() {
    if (!pendingDelete) return;

    setDeleteError(null);
    try {
      await onDelete(pendingDelete.threadId);
      setPendingDelete(null);
    } catch {
      setDeleteError('Failed to delete chat. Please try again.');
    }
  }

  useEffect(() => {
    if (!pendingDelete) return;

    cancelDeleteRef.current?.focus();

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDeleteDialog();
        return;
      }

      if (event.key !== 'Tab') return;
      const buttons =
        dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      if (!buttons?.length) return;

      const firstButton = buttons[0];
      const lastButton = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === firstButton) {
        event.preventDefault();
        lastButton.focus();
      } else if (!event.shiftKey && document.activeElement === lastButton) {
        event.preventDefault();
        firstButton.focus();
      }
    }

    document.addEventListener('keydown', handleDialogKeyDown);
    return () => document.removeEventListener('keydown', handleDialogKeyDown);
  }, [pendingDelete]);

  return (
    <>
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

        <button type="button" className="ai-new-chat-btn" onClick={onNewChat} disabled={disabled}>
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
                const isSwitching = conversation.threadId === switchingThreadId;
                const isDeleting = conversation.threadId === deletingConversationId;
                const metaDay = formatDay(conversation.lastActiveAt);

                return (
                  <div
                    key={conversation.threadId}
                    className={`ai-recent-item${isActive ? ' is-active' : ''}${busy ? ' is-disabled' : ''}`}
                  >
                    <button
                      type="button"
                      className="ai-recent-item-select"
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => onSelect(conversation.threadId)}
                      disabled={busy}
                    >
                      <span className="ai-recent-item-top">
                        <span className="ai-recent-item-title">{conversation.title}</span>
                        {isSwitching ? (
                          <Loader2
                            size={14}
                            className="ai-spin ai-recent-item-spinner"
                            aria-label="Opening chat"
                          />
                        ) : null}
                      </span>
                      <span className="ai-recent-item-preview">
                        {conversation.preview || 'No messages yet'}
                      </span>
                      <span className="ai-recent-item-meta">
                        <span className="ai-recent-active-dot" aria-hidden="true" />
                        {`Active · ${metaDay}`}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="ai-recent-delete"
                      aria-label={`Delete chat: ${conversation.title}`}
                      title="Delete chat"
                      onClick={() => requestDelete(conversation)}
                      disabled={busy || isDeleting}
                    >
                      {isDeleting ? (
                        <Loader2 size={14} className="ai-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 size={14} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
        {(hasPreviousPage || hasNextPage) && (
          <div className="ai-recent-pagination" aria-label="Recent chat pages">
            <button
              type="button"
              className="ai-recent-page-btn"
              onClick={onPreviousPage}
              disabled={!hasPreviousPage || loadingMore}
            >
              Previous
            </button>
            <span aria-live="polite">Page {pageNumber}</span>
            <button
              type="button"
              className="ai-recent-page-btn"
              onClick={onNextPage}
              disabled={!hasNextPage || loadingMore}
            >
              {loadingMore ? <Loader2 size={13} className="ai-spin" aria-hidden="true" /> : null}
              Next
            </button>
          </div>
        )}
      </aside>
      {pendingDelete &&
        createPortal(
          <div className="ai-delete-dialog-backdrop">
            <div
              ref={dialogRef}
              className="ai-delete-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="ai-delete-dialog-title"
              aria-describedby="ai-delete-dialog-description"
            >
              <div className="ai-delete-dialog-icon" aria-hidden="true">
                <Trash2 size={18} />
              </div>
              <h2 id="ai-delete-dialog-title">Delete conversation?</h2>
              <p id="ai-delete-dialog-description">
                "{pendingDelete.title}" and its messages will be permanently deleted. This cannot be
                undone.
              </p>
              {deleteError && (
                <div className="ai-delete-dialog-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{deleteError}</span>
                </div>
              )}
              <div className="ai-delete-dialog-actions">
                <button
                  ref={cancelDeleteRef}
                  type="button"
                  className="ai-delete-cancel"
                  onClick={closeDeleteDialog}
                  disabled={Boolean(deletingConversationId)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ai-delete-confirm"
                  onClick={() => void confirmDelete()}
                  disabled={Boolean(deletingConversationId)}
                >
                  {deletingConversationId === pendingDelete.threadId ? (
                    <Loader2 size={14} className="ai-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 size={14} aria-hidden="true" />
                  )}
                  {deletingConversationId === pendingDelete.threadId
                    ? 'Deleting...'
                    : 'Delete chat'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
