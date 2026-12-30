import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';

export interface MentionUser {
  id: string;
  name: string;
  email: string;
}

export function getMentionHandle(user: Pick<MentionUser, 'email' | 'name'>): string {
  const emailPrefix = user.email?.split('@')[0]?.trim();
  if (emailPrefix) return emailPrefix;
  return user.name.trim().replace(/\s+/g, '.').toLowerCase();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ActiveMention {
  start: number;
  end: number;
  query: string;
}

function findActiveMention(text: string, caret: number): ActiveMention | null {
  const before = text.slice(0, caret);
  const match = before.match(/(?:^|[\s([{"'])@([a-zA-Z0-9._-]*)$/);
  if (!match) return null;
  const query = match[1] ?? '';
  const start = caret - query.length - 1;
  if (start < 0 || text[start] !== '@') return null;
  return { start, end: caret, query };
}

export interface MentionTextareaProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  members: MentionUser[];
  currentUserId?: string;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Called on Enter when mention suggestions are closed (e.g. submit chat message). */
  onSubmitKey?: () => void;
  /** Prefer opening the suggestion list above the textarea (great for bottom chat composers). */
  preferUp?: boolean;
  'aria-label'?: string;
}

interface PopupCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  openUp: boolean;
}

/**
 * Textarea with `@handle` autosuggestions matching the 3D lavender-white TaskBoard theme.
 * Renders its popup in a portal so it never clips inside modals or scrollable containers.
 */
export function MentionTextarea({
  id,
  value,
  onChange,
  members,
  currentUserId,
  placeholder,
  rows = 2,
  maxLength,
  disabled = false,
  className,
  style,
  onSubmitKey,
  preferUp = false,
  'aria-label': ariaLabel,
}: MentionTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [activeMention, setActiveMention] = useState<ActiveMention | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [coords, setCoords] = useState<PopupCoords | null>(null);

  const uniqueMembers = useMemo(() => {
    const map = new Map<string, MentionUser>();
    for (const m of members) {
      if (!m?.id || m.id === currentUserId) continue;
      if (!map.has(m.id)) {
        map.set(m.id, m);
      }
    }
    return Array.from(map.values());
  }, [members, currentUserId]);

  const suggestions = useMemo(() => {
    if (!activeMention) return [];
    const q = activeMention.query.trim().toLowerCase();
    return uniqueMembers
      .filter((m) => {
        if (!q) return true;
        const handle = getMentionHandle(m).toLowerCase();
        return (
          handle.includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q)
        );
      })
      .slice(0, 7);
  }, [activeMention, uniqueMembers]);

  const isOpen = Boolean(activeMention && !disabled);

  const updateCoords = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 8;
    const width = Math.min(340, Math.max(240, rect.width), vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.left, vw - width - margin));
    const spaceAbove = rect.top - margin - gap;
    const spaceBelow = vh - rect.bottom - margin - gap;
    const openUp = preferUp
      ? spaceAbove >= 140 || spaceAbove >= spaceBelow
      : spaceBelow < 220 && spaceAbove > spaceBelow;

    setCoords({
      left,
      width,
      openUp,
      ...(openUp
        ? { bottom: vh - rect.top + gap }
        : { top: rect.bottom + gap }),
    });
  }, [preferUp]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateCoords();
    setHighlightedIndex(0);
  }, [isOpen, activeMention?.query, suggestions.length, updateCoords]);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node | null;
      if (!target) return;
      if (textareaRef.current?.contains(target)) return;
      if (popupRef.current?.contains(target)) return;
      setActiveMention(null);
    }

    function handleViewportChange(e: Event) {
      if (e.type === 'scroll' && popupRef.current?.contains(e.target as Node | null)) {
        return;
      }
      updateCoords();
    }

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [isOpen, updateCoords]);

  useEffect(() => {
    if (!isOpen || !popupRef.current) return;
    const active = popupRef.current.querySelector<HTMLElement>(
      `[data-mention-index="${highlightedIndex}"]`,
    );
    active?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, highlightedIndex]);

  function syncMentionFromCaret(nextValue: string, caret: number | null) {
    if (caret === null) {
      setActiveMention(null);
      return;
    }
    setActiveMention(findActiveMention(nextValue, caret));
  }

  function insertMention(member: MentionUser) {
    if (!activeMention) return;
    const handle = getMentionHandle(member);
    const insertion = `@${handle} `;
    const before = value.slice(0, activeMention.start);
    const after = value.slice(activeMention.end);
    const rawNext = `${before}${insertion}${after}`;
    const next = maxLength ? rawNext.slice(0, maxLength) : rawNext;
    const nextCaret = Math.min(before.length + insertion.length, next.length);

    onChange(next);
    setActiveMention(null);

    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (isOpen && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex(
          (prev) => (prev - 1 + suggestions.length) % suggestions.length,
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        const chosen = suggestions[highlightedIndex];
        if (chosen) {
          e.preventDefault();
          insertMention(chosen);
          return;
        }
      }
    }

    if (isOpen && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setActiveMention(null);
      return;
    }

    if (onSubmitKey && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmitKey();
    }
  }

  return (
    <>
      <textarea
        ref={textareaRef}
        id={id}
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          syncMentionFromCaret(next, e.target.selectionStart ?? next.length);
        }}
        onClick={(e) =>
          syncMentionFromCaret(e.currentTarget.value, e.currentTarget.selectionStart)
        }
        onKeyUp={(e) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
            syncMentionFromCaret(
              e.currentTarget.value,
              e.currentTarget.selectionStart,
            );
          }
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          // Small delay lets click/mousedown handlers on the popup complete.
          window.setTimeout(() => setActiveMention(null), 120);
        }}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        className={className}
        style={style}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={isOpen}
      />

      {isOpen &&
        coords &&
        createPortal(
          <div
            ref={popupRef}
            role="listbox"
            aria-label="Mention teammate"
            className={`tb-mention-menu${coords.openUp ? ' is-up' : ''}`}
            style={{
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
            }}
          >
            <div className="tb-mention-head">Mention a teammate</div>
            {suggestions.length === 0 ? (
              <div className="tb-mention-empty">
                {uniqueMembers.length === 0
                  ? 'No other teammates available to mention yet'
                  : 'No matching teammates'}
              </div>
            ) : (
            <div className="tb-mention-list">
              {suggestions.map((member, idx) => {
                const handle = getMentionHandle(member);
                const active = idx === highlightedIndex;
                return (
                  <button
                    key={member.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-mention-index={idx}
                    className={`tb-mention-item${active ? ' is-active' : ''}`}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertMention(member);
                    }}
                  >
                    <span className="tb-mention-avatar" aria-hidden="true">
                      {getInitials(member.name || member.email)}
                    </span>
                    <span className="tb-mention-copy">
                      <span className="tb-mention-name">{member.name || member.email}</span>
                      <span className="tb-mention-handle">@{handle}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
