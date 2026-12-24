import { HelpCircle, Sparkles, User } from 'lucide-react';
import type { AiMessage } from '../types/ai.types';
import { AiStaticResultView } from './AiStaticResultView';
import { AiTaskResultCard } from './AiTaskResultCard';

function formatMessageTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AiMessageBubble({ message }: { message: AiMessage }) {
  const isUser = message.role === 'USER';
  const results = message.result ?? [];
  const staticResponse =
    !isUser && !message.awaitingClarification
      ? message.staticResponse
      : undefined;
  const showResults =
    !isUser && !message.awaitingClarification && results.length > 0;
  const hasStructuredContent = showResults || Boolean(staticResponse);
  const timeLabel = formatMessageTime(message.createdAt);

  return (
    <div
      className={`ai-msg ${isUser ? 'user' : 'assistant'} ${hasStructuredContent ? 'has-results' : ''}`}
      data-role={message.role}
    >
      <div
        className={`ai-avatar ${isUser ? 'ai-avatar-user' : 'ai-avatar-ai'}`}
        aria-hidden="true"
      >
        {isUser ? <User size={15} /> : <Sparkles size={15} />}
      </div>

      <div className="ai-msg-body">
        <div className="ai-bubble">
          {message.awaitingClarification && (
            <div className="ai-bubble-tag">
              <HelpCircle size={13} aria-hidden="true" />
              Clarification needed
            </div>
          )}

          <p className="ai-bubble-text">{message.content}</p>

          {staticResponse && (
            <AiStaticResultView response={staticResponse} />
          )}

          {showResults && (
            <div className="ai-results">
              <div className="ai-results-head">
                <span>Matching tasks</span>
                <span className="ai-results-count">{results.length}</span>
              </div>
              <div className="ai-results-grid">
                {results.map((task, index) => (
                  <AiTaskResultCard
                    key={task.taskId || `${message.id}-task-${index}`}
                    result={task}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {timeLabel && (
          <time className="ai-msg-time" dateTime={message.createdAt}>
            {timeLabel}
          </time>
        )}
      </div>
    </div>
  );
}
