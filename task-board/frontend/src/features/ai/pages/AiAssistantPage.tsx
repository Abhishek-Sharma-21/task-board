import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CalendarDays,
  CalendarRange,
  Clock,
  FolderKanban,
  HelpCircle,
  ListTodo,
  Loader2,
  MessageSquare,
  Pause,
  Plus,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useAiStore } from '../store/ai.store';
import {
  STATIC_PROMPT_LABELS,
  type AiStaticPromptType,
} from '../types/ai.types';
import { AiMessageBubble } from '../components/AiMessageBubble';
import { AiRecentChats } from '../components/AiRecentChats';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import iconAi from '../../../assets/images/icon-ai.webp';
import '../ai-assistant.css';

const MAX_MESSAGE_LENGTH = 1000;

const STATIC_PROMPTS = [
  { type: 'SHOW_MY_TASKS', icon: ListTodo },
  { type: 'SHOW_MY_PROJECTS', icon: FolderKanban },
  { type: 'SHOW_TODAYS_TASKS', icon: Clock },
  { type: 'SHOW_TASK_SUMMARY', icon: Sparkles },
] as const;

const QUICK_ACTIONS = [
  { label: 'Plan my day', icon: CalendarDays },
  { label: 'Review my week', icon: CalendarRange },
] as const;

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
  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId,
  );
  const personalWorkspaceId = useOrganizationStore(
    (state) => state.personalWorkspace?.id,
  );

  const threadId = useAiStore((s) => s.threadId);
  const draft = useAiStore((s) => s.draft);
  const setDraft = useAiStore((s) => s.setDraft);
  const messages = useAiStore((s) => s.messages ?? []);
  const pendingMessage = useAiStore((s) => s.pendingMessage);
  const awaitingClarification = useAiStore((s) => s.awaitingClarification);
  const hasMoreHistory = useAiStore((s) => s.hasMoreHistory);
  const loadingHistory = useAiStore((s) => s.loadingHistory);
  const loadingOlder = useAiStore((s) => s.loadingOlder);
  const sending = useAiStore((s) => s.sending);
  const isPaused = useAiStore((s) => s.isPaused);
  const error = useAiStore((s) => s.error);
  const switchingThreadId = useAiStore((s) => s.switchingThreadId);
  const conversations = useAiStore((s) => s.conversations ?? []);
  const conversationPage = useAiStore((s) => s.conversationPage ?? 1);
  const conversationTotalPages = useAiStore((s) => s.conversationTotalPages ?? 1);
  const conversationTotalCount = useAiStore((s) => s.conversationTotalCount ?? 0);
  const hasPreviousConversationsPage = useAiStore((s) => s.hasPreviousConversationsPage ?? false);
  const hasNextConversationsPage = useAiStore((s) => s.hasNextConversationsPage ?? false);
  const loadingConversations = useAiStore((s) => s.loadingConversations);
  const loadingMoreConversations = useAiStore(
    (s) => s.loadingMoreConversations,
  );
  const conversationsError = useAiStore((s) => s.conversationsError);
  const deletingConversationId = useAiStore(
    (s) => s.deletingConversationId,
  );

  const sendMessage = useAiStore((s) => s.sendMessage);
  const stopMessage = useAiStore((s) => s.stopMessage);
  const sendStaticPrompt = useAiStore((s) => s.sendStaticPrompt);
  const loadHistory = useAiStore((s) => s.loadHistory);
  const loadOlderMessages = useAiStore((s) => s.loadOlderMessages);
  const loadConversations = useAiStore((s) => s.loadConversations);
  const loadConversationsPage = useAiStore((s) => s.loadConversationsPage);
  const deleteConversation = useAiStore((s) => s.deleteConversation);
  const openConversation = useAiStore((s) => s.openConversation);
  const startNewConversation = useAiStore((s) => s.startNewConversation);
  const clearError = useAiStore((s) => s.clearError);

  const [recentOpen, setRecentOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    document.body.classList.add('ai-assistant-active');

    const syncViewport = () => {
      const height = viewport?.height ?? window.innerHeight;
      root.style.setProperty(
        '--ai-viewport-height',
        `${Math.round(height)}px`,
      );
      document.body.classList.toggle(
        'ai-keyboard-open',
        window.innerHeight - height > 140,
      );
    };

    syncViewport();
    viewport?.addEventListener('resize', syncViewport);
    viewport?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);

    return () => {
      document.body.classList.remove('ai-assistant-active', 'ai-keyboard-open');
      root.style.removeProperty('--ai-viewport-height');
      viewport?.removeEventListener('resize', syncViewport);
      viewport?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (activeRouteThreadId) {
      const state = useAiStore.getState();
      if (
        state.threadId === activeRouteThreadId &&
        (state.messages.length > 0 ||
          state.loadingHistory ||
          state.sending ||
          state.isPaused)
      ) {
        return;
      }
      if (state.switchingThreadId === activeRouteThreadId) return;
      void openConversation(activeRouteThreadId);
      return;
    }

    const state = useAiStore.getState();
    if (state.threadId) {
      navigate(`/ai/${state.threadId}`, { replace: true });
    }
  }, [activeRouteThreadId, navigate, openConversation]);

  useEffect(() => {
    if (!activeRouteThreadId) return;
    const state = useAiStore.getState();
    if (state.threadId === activeRouteThreadId) return;
    if (state.loadingHistory || state.switchingThreadId || state.error) return;
    navigate('/ai', { replace: true });
  }, [
    activeRouteThreadId,
    threadId,
    loadingHistory,
    switchingThreadId,
    error,
    navigate,
  ]);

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
  }, [draft]);

  const canSend =
    !sending &&
    !isPaused &&
    !loadingHistory &&
    !switchingThreadId &&
    !deletingConversationId;
  const canStop = sending || isPaused;
  const canUseStaticPrompt = canSend && !awaitingClarification;

  async function submitStaticPrompt(promptType: AiStaticPromptType) {
    if (!canUseStaticPrompt) return;
    const ok = await sendStaticPrompt(promptType);
    if (!ok) return;
    const nextThreadId = useAiStore.getState().threadId;
    if (nextThreadId && nextThreadId !== activeRouteThreadId) {
      navigate(`/ai/${nextThreadId}`, {
        replace: activeRouteThreadId === null,
      });
    }
  }

  async function submitQuickAction(prompt: string) {
    if (!canUseStaticPrompt) return;
    const ok = await sendMessage(prompt);
    if (!ok) return;
    const nextThreadId = useAiStore.getState().threadId;
    if (nextThreadId && nextThreadId !== activeRouteThreadId) {
      navigate(`/ai/${nextThreadId}`, {
        replace: activeRouteThreadId === null,
      });
    }
    textareaRef.current?.focus();
  }

  async function submitText(raw: string) {
    const text = raw.trim();
    if (!text || !canSend) return;
    const ok = await sendMessage(text, {
      organizationId: selectedOrganizationId ?? personalWorkspaceId ?? undefined,
    });
    if (ok) {
      setDraft('');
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
    void submitText(draft);
  }

  async function handleStopMessage() {
    const restored = await stopMessage();
    if (restored) {
      setDraft(restored);
    }
    textareaRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitText(draft);
    }
  }

  function handleNewChat() {
    if (deletingConversationId) return;
    startNewConversation();
    setRecentOpen(false);
    if (routeThreadId) {
      navigate('/ai');
    }
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function handleSelectConversation(nextThreadId: string) {
    if (sending || deletingConversationId) return;
    setRecentOpen(false);
    if (activeRouteThreadId === nextThreadId) return;
    navigate(`/ai/${nextThreadId}`);
  }

  async function handleDeleteConversation(nextThreadId: string) {
    const wasActive =
      nextThreadId === activeRouteThreadId ||
      nextThreadId === useAiStore.getState().threadId;
    const deleted = await deleteConversation(nextThreadId);

    if (deleted && wasActive) {
      navigate('/ai', { replace: true });
    }
  }

  const showHistorySkeleton = loadingHistory && messages.length === 0;
  const showWelcome =
    !showHistorySkeleton &&
    messages.length === 0 &&
    !pendingMessage;
  const showHeaderActions =
    Boolean(threadId || messages.length > 0);

  return (
    <section className="ai-page" aria-label="AI Assistant">
      <div className="ai-layout">
        <div className="ai-center">
          <header className="ai-hero">
            <div className="ai-hero-main">
              <div className="ai-hero-orb" aria-hidden="true">
                <img src={iconAi} alt="" className="ai-hero-orb-img" />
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
                <button
                  type="button"
                  className="ai-btn ai-btn-ghost"
                  onClick={handleNewChat}
                   disabled={Boolean(deletingConversationId)}
                >
                  <Plus size={15} aria-hidden="true" />
                  New chat
                </button>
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
                        <img src={iconAi} alt="" className="ai-welcome-orb-img" />
                      </div>
                      <h2>How can I help with your tasks?</h2>
                      <p>
                        I can search across your personal and organization
                        workspaces, filter by status, priority, or due date, and
                        show you what needs attention.
                      </p>
                      <div className="ai-suggestions">
                        {QUICK_ACTIONS.map(({ label, icon: Icon }) => (
                          <button
                            key={label}
                            type="button"
                            className="ai-suggestion"
                            onClick={() => void submitQuickAction(label)}
                            disabled={!canUseStaticPrompt}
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
                        {STATIC_PROMPTS.map(({ type, icon: Icon }) => (
                          <button
                            key={type}
                            type="button"
                            className="ai-suggestion"
                            onClick={() => void submitStaticPrompt(type)}
                            disabled={!canUseStaticPrompt}
                          >
                            <span
                              className="ai-suggestion-icon"
                              aria-hidden="true"
                            >
                              <Icon size={15} />
                            </span>
                            {STATIC_PROMPT_LABELS[type]}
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
                      <div className="ai-msg assistant ai-pending-response">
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
                          <div className="ai-response-skeleton" aria-hidden="true">
                            <div className="ai-response-skeleton-copy">
                              <span className="skeleton" />
                              <span className="skeleton" />
                              <span className="skeleton" />
                            </div>
                            <div className="ai-response-skeleton-grid">
                              {[0, 1].map((index) => (
                                <div className="ai-response-skeleton-card" key={index}>
                                  <div className="ai-response-skeleton-head">
                                    <span className="skeleton ai-response-skeleton-icon" />
                                    <span className="skeleton ai-response-skeleton-title" />
                                    <span className="skeleton ai-response-skeleton-badge" />
                                  </div>
                                  <div className="ai-response-skeleton-meta">
                                    <span className="skeleton ai-response-skeleton-pill" />
                                    <span className="skeleton ai-response-skeleton-project" />
                                  </div>
                                </div>
                              ))}
                            </div>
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

                <form className="ai-composer" onSubmit={handleSubmit}>
                    {messages.length > 0 && (
                      <div
                        className="ai-quick-prompts"
                        role="group"
                        aria-label="Quick prompts"
                      >
                        {QUICK_ACTIONS.map(({ label, icon: Icon }) => (
                          <button
                            key={label}
                            type="button"
                            className="ai-quick-prompt"
                            onClick={() => void submitQuickAction(label)}
                            disabled={!canUseStaticPrompt}
                          >
                            <Icon size={13} aria-hidden="true" />
                            {label}
                          </button>
                        ))}
                      </div>
                    )}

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
                        value={draft}
                        onChange={(e) =>
                          setDraft(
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
                        disabled={sending || loadingHistory}
                      />
                      <button
                        type="button"
                        className="ai-send-btn"
                        disabled={!canSend && !canStop}
                        aria-label={canStop ? 'Stop generating' : 'Send message'}
                        title={canStop ? 'Stop generation' : 'Send message'}
                        onClick={canStop ? handleStopMessage : handleSubmit}
                      >
                        {canStop ? (
                          <Pause
                            size={17}
                            fill="currentColor"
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
                          draft.length >= MAX_MESSAGE_LENGTH
                            ? 'ai-char-limit'
                            : ''
                        }
                      >
                        {draft.length}/{MAX_MESSAGE_LENGTH}
                      </span>
                    </div>
                  </form>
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
          hasPreviousPage={hasPreviousConversationsPage}
          hasNextPage={hasNextConversationsPage}
          totalCount={conversationTotalCount}
          totalPages={conversationTotalPages}
          pageNumber={conversationPage}
          error={conversationsError}
          deletingConversationId={deletingConversationId}
          open={recentOpen}
          disabled={sending || Boolean(deletingConversationId)}
          newChatDisabled={Boolean(deletingConversationId)}
          onSelect={handleSelectConversation}
          onDelete={handleDeleteConversation}
          onNewChat={handleNewChat}
          onPageChange={(page) => void loadConversationsPage(page)}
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
