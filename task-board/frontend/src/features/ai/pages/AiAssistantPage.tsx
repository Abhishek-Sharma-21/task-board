import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Clock,
  Flame,
  HelpCircle,
  ListTodo,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useAiStore } from '../store/ai.store';
import { AiMessageBubble } from '../components/AiMessageBubble';
import { AiRecentChats } from '../components/AiRecentChats';
import '../ai-assistant.css';

const MAX_MESSAGE_LENGTH = 1000;
let hasHandledInitialAiRoute = false;

const SUGGESTIONS = [
  { label: 'Show all my TODO tasks', icon: ListTodo },
  { label: 'What are my high priority tasks?', icon: Flame },
  { label: 'Which tasks are overdue?', icon: Clock },
  { label: 'Show tasks in my personal workspace', icon: User },
] as const;

function formatEndedAt(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ConversationSkeleton() {
  return (
    <div
      className="ai-history-skeleton"
      role="status"
      aria-busy="true"
      aria-label="Loading conversation"
    >
      <div className="ai-sk-row assistant">
        <div className="skeleton ai-sk-avatar" />
        <div className="ai-sk-bubble">
          <div className="skeleton ai-sk-line" style={{ width: '62%' }} />
          <div className="skeleton ai-sk-line" style={{ width: '84%' }} />
          <div className="skeleton ai-sk-line" style={{ width: '45%' }} />
        </div>
      </div>
      <div className="ai-sk-row user">
        <div className="skeleton ai-sk-avatar" />
        <div className="skeleton ai-sk-line ai-sk-user-bubble" style={{ width: '38%' }} />
      </div>
      <div className="ai-sk-row assistant">
        <div className="skeleton ai-sk-avatar" />
        <div className="ai-sk-bubble">
          <div className="skeleton ai-sk-line" style={{ width: '72%' }} />
          <div className="skeleton ai-sk-line" style={{ width: '55%' }} />
        </div>
      </div>
    </div>
  );
}

export function AiAssistantPage() {
  const navigate = useNavigate();
  const { threadId: routeThreadId } = useParams<{ threadId?: string }>();
  const activeRouteThreadId = routeThreadId ?? null;

  const threadId = useAiStore((s) => s.threadId);
  const messages = useAiStore((s) => s.messages);
  const pendingMessage = useAiStore((s) => s.pendingMessage);
  const awaitingClarification = useAiStore((s) => s.awaitingClarification);
  const endedAt = useAiStore((s) => s.endedAt);
  const hasMoreHistory = useAiStore((s) => s.hasMoreHistory);
  const loadingHistory = useAiStore((s) => s.loadingHistory);
  const loadingOlder = useAiStore((s) => s.loadingOlder);
  const sending = useAiStore((s) => s.sending);
  const ending = useAiStore((s) => s.ending);
  const error = useAiStore((s) => s.error);
  const switchingThreadId = useAiStore((s) => s.switchingThreadId);
  const conversations = useAiStore((s) => s.conversations);
  const hasMoreConversations = useAiStore((s) => s.hasMoreConversations);
  const loadingConversations = useAiStore((s) => s.loadingConversations);
  const loadingMoreConversations = useAiStore(
    (s) => s.loadingMoreConversations,
  );
  const conversationsError = useAiStore((s) => s.conversationsError);

  const sendMessage = useAiStore((s) => s.sendMessage);
  const loadHistory = useAiStore((s) => s.loadHistory);
  const loadOlderMessages = useAiStore((s) => s.loadOlderMessages);
  const endConversation = useAiStore((s) => s.endConversation);
  const loadConversations = useAiStore((s) => s.loadConversations);
  const loadMoreConversations = useAiStore((s) => s.loadMoreConversations);
  const openConversation = useAiStore((s) => s.openConversation);
  const startNewConversation = useAiStore((s) => s.startNewConversation);
  const clearError = useAiStore((s) => s.clearError);

  const [composer, setComposer] = useState('');
  const [recentOpen, setRecentOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (activeRouteThreadId) {
      hasHandledInitialAiRoute = true;
      const state = useAiStore.getState();
      if (
        state.threadId === activeRouteThreadId &&
        (state.messages.length > 0 || state.loadingHistory)
      ) {
        return;
      }
      if (state.switchingThreadId === activeRouteThreadId) return;
      void openConversation(activeRouteThreadId);
      return;
    }

    const state = useAiStore.getState();
    if (!hasHandledInitialAiRoute) {
      hasHandledInitialAiRoute = true;
      if (state.threadId) {
        navigate(`/ai/${state.threadId}`, { replace: true });
      }
      return;
    }

    if (state.threadId) {
      state.startNewConversation();
    }
  }, [activeRouteThreadId, navigate, openConversation]);

  useEffect(() => {
    const end = messagesEndRef.current;
    if (end && typeof end.scrollIntoView === 'function') {
      end.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, pendingMessage, sending, awaitingClarification]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight || 24, 160)}px`;
  }, [composer]);

  const canInteract =
    !sending &&
    !ending &&
    !endedAt &&
    !loadingHistory &&
    !switchingThreadId;

  async function submitText(raw: string) {
    const text = raw.trim();
    if (!text || !canInteract) return;
    const ok = await sendMessage(text);
    if (ok) {
      setComposer('');
      const nextThreadId = useAiStore.getState().threadId;
      if (nextThreadId && nextThreadId !== activeRouteThreadId) {
        navigate(`/ai/${nextThreadId}`, {
          replace: activeRouteThreadId === null,
        });
      }
      textareaRef.current?.focus();
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitText(composer);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitText(composer);
    }
  }

  function handleNewChat() {
    if (sending || ending) return;
    startNewConversation();
    setComposer('');
    setRecentOpen(false);
    if (routeThreadId) {
      navigate('/ai');
    }
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function handleSelectConversation(nextThreadId: string) {
    if (sending || ending || switchingThreadId) return;
    setRecentOpen(false);
    if (activeRouteThreadId === nextThreadId) return;
    navigate(`/ai/${nextThreadId}`);
  }

  const showHistorySkeleton = loadingHistory && messages.length === 0;
  const showWelcome =
    !showHistorySkeleton &&
    !endedAt &&
    messages.length === 0 &&
    !pendingMessage;
  const endedLabel = formatEndedAt(endedAt);
  const showHeaderActions =
    !endedAt && Boolean(threadId || messages.length > 0);

  return (
    <section className="ai-page" aria-label="AI Assistant">
      <div className="ai-layout">
        <div className="ai-center">
          <header className="ai-hero">
            <div className="ai-hero-main">
              <div className="ai-hero-orb" aria-hidden="true">
                <Sparkles size={22} />
              </div>
              <div className="ai-hero-copy">
                <span className="ai-eyebrow">TaskBoard Intelligence</span>
                <h1>AI Task Assistant</h1>
                <p>
                  Ask about tasks, deadlines, priorities, and workspaces in
                  natural language.
                </p>
              </div>
            </div>

            <div className="ai-hero-actions">
              <button
                type="button"
                className="ai-btn ai-btn-ghost ai-recent-toggle"
                onClick={() => setRecentOpen(true)}
                aria-label="Open recent chats"
                aria-controls="ai-recent-panel"
                aria-expanded={recentOpen}
              >
                <MessageSquare size={15} aria-hidden="true" />
                Recent
                {conversations.length > 0 && (
                  <span className="ai-recent-toggle-count">
                    {conversations.length}
                  </span>
                )}
              </button>

              {showHeaderActions && (
                <>
                  <button
                    type="button"
                    className="ai-btn ai-btn-ghost"
                    onClick={handleNewChat}
                    disabled={sending || ending}
                  >
                    <Plus size={15} aria-hidden="true" />
                    New chat
                  </button>
                  <button
                    type="button"
                    className="ai-btn ai-btn-subtle-danger"
                    onClick={() => void endConversation()}
                    disabled={
                      ending ||
                      sending ||
                      !threadId ||
                      loadingHistory ||
                      Boolean(switchingThreadId)
                    }
                  >
                    {ending ? (
                      <Loader2 size={15} className="ai-spin" aria-hidden="true" />
                    ) : (
                      <Lock size={14} aria-hidden="true" />
                    )}
                    {ending ? 'Ending...' : 'End chat'}
                  </button>
                </>
              )}
            </div>
          </header>

          <div className="ai-chat-card">
            {showHistorySkeleton ? (
              <ConversationSkeleton />
            ) : (
              <>
                <div
                  className="ai-messages"
                  role="log"
                  aria-live="polite"
                  aria-label="Conversation"
                >
                  {showWelcome && (
                    <div className="ai-welcome">
                      <div className="ai-welcome-orb" aria-hidden="true">
                        <Sparkles size={26} />
                      </div>
                      <h2>How can I help with your tasks?</h2>
                      <p>
                        I can search across your personal and organization
                        workspaces, filter by status, priority, or due date, and
                        show you what needs attention.
                      </p>
                      <div className="ai-suggestions">
                        {SUGGESTIONS.map(({ label, icon: Icon }) => (
                          <button
                            key={label}
                            type="button"
                            className="ai-suggestion"
                            onClick={() => void submitText(label)}
                            disabled={!canInteract}
                          >
                            <span
                              className="ai-suggestion-icon"
                              aria-hidden="true"
                            >
                              <Icon size={15} />
                            </span>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {hasMoreHistory && (
                    <div className="ai-older-wrap">
                      <button
                        type="button"
                        className="ai-older-btn"
                        onClick={() => void loadOlderMessages()}
                        disabled={loadingOlder}
                      >
                        {loadingOlder ? (
                          <Loader2
                            size={14}
                            className="ai-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        {loadingOlder
                          ? 'Loading older messages...'
                          : 'Load older messages'}
                      </button>
                    </div>
                  )}

                  {messages.map((message) => (
                    <AiMessageBubble key={message.id} message={message} />
                  ))}

                  {pendingMessage && (
                    <>
                      <div className="ai-msg user" data-role="USER">
                        <div
                          className="ai-avatar ai-avatar-user"
                          aria-hidden="true"
                        >
                          <User size={15} />
                        </div>
                        <div className="ai-msg-body">
                          <div className="ai-bubble">
                            <p className="ai-bubble-text">{pendingMessage}</p>
                          </div>
                        </div>
                      </div>
                      <div className="ai-msg assistant">
                        <div
                          className="ai-avatar ai-avatar-ai"
                          aria-hidden="true"
                        >
                          <Sparkles size={15} />
                        </div>
                        <div className="ai-msg-body">
                          <div
                            className="ai-bubble ai-typing-bubble"
                            role="status"
                            aria-label="AI assistant is thinking"
                          >
                            <span className="ai-typing-dots" aria-hidden="true">
                              <span />
                              <span />
                              <span />
                            </span>
                            <span className="ai-typing-label">Thinking...</span>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {error && (
                  <div className="ai-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span className="ai-error-text">{error}</span>
                    {threadId &&
                      messages.length === 0 &&
                      !endedAt &&
                      !loadingHistory && (
                        <button
                          type="button"
                          className="ai-error-retry"
                          onClick={() => {
                            clearError();
                            void loadHistory();
                          }}
                        >
                          Retry
                        </button>
                      )}
                    <button
                      type="button"
                      className="ai-error-dismiss"
                      onClick={clearError}
                      aria-label="Dismiss error"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {endedAt ? (
                  <div className="ai-ended" role="status">
                    <div className="ai-ended-info">
                      <span className="ai-ended-icon" aria-hidden="true">
                        <Lock size={16} />
                      </span>
                      <div>
                        <strong>
                          {endedLabel
                            ? `This conversation ended on ${endedLabel}`
                            : 'This conversation has ended'}
                        </strong>
                        <span>Read-only conversation. Start a new chat to continue.</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form className="ai-composer" onSubmit={handleSubmit}>
                    {awaitingClarification && !sending && (
                      <div className="ai-clarify-hint">
                        <HelpCircle size={14} aria-hidden="true" />
                        I need a bit more detail to find the right tasks —
                        reply below to continue.
                      </div>
                    )}

                    <div className="ai-composer-box">
                      <textarea
                        ref={textareaRef}
                        className="ai-composer-input"
                        value={composer}
                        onChange={(e) =>
                          setComposer(
                            e.target.value.slice(0, MAX_MESSAGE_LENGTH),
                          )
                        }
                        onKeyDown={handleKeyDown}
                        placeholder={
                          awaitingClarification
                            ? 'Type your clarification...'
                            : 'Ask about your tasks...'
                        }
                        aria-label="Message the AI assistant"
                        rows={1}
                        maxLength={MAX_MESSAGE_LENGTH}
                        disabled={sending || ending || loadingHistory}
                      />
                      <button
                        type="submit"
                        className="ai-send-btn"
                        disabled={!composer.trim() || !canInteract}
                        aria-label="Send message"
                        title="Send message"
                      >
                        {sending ? (
                          <Loader2
                            size={18}
                            className="ai-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Send size={17} aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <div className="ai-composer-foot">
                      <span>
                        <kbd>Enter</kbd> to send
                        <span className="ai-foot-sep">·</span>
                        <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line
                      </span>
                      <span
                        className={
                          composer.length >= MAX_MESSAGE_LENGTH
                            ? 'ai-char-limit'
                            : ''
                        }
                      >
                        {composer.length}/{MAX_MESSAGE_LENGTH}
                      </span>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>

        <AiRecentChats
          conversations={conversations}
          activeThreadId={activeRouteThreadId ?? threadId}
          switchingThreadId={switchingThreadId}
          loading={loadingConversations}
          loadingMore={loadingMoreConversations}
          hasMore={hasMoreConversations}
          error={conversationsError}
          open={recentOpen}
          disabled={sending || ending}
          onSelect={handleSelectConversation}
          onNewChat={handleNewChat}
          onLoadMore={() => void loadMoreConversations()}
          onRetry={() => void loadConversations()}
          onClose={() => setRecentOpen(false)}
        />

        {recentOpen && (
          <button
            type="button"
            className="ai-recent-backdrop"
            aria-label="Close recent chats"
            onClick={() => setRecentOpen(false)}
          />
        )}
      </div>
    </section>
  );
}
