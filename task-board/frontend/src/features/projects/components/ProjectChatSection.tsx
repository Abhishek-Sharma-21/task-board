import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  File as FileIcon,
  MessageSquare,
  MoreVertical,
  Paperclip,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from '../../../store/toast.store';
import { ChatMessagesSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/store/auth.store';
import { useProjectChat } from '../hooks/useProjectChat';
import {
  downloadProjectFile,
  formatFileSize,
  isPreviewableFile,
  openProjectFilePreview,
} from '../utils/project-file.utils';
import type { ProjectChatMessage, ProjectFileRecord } from '../types/project.types';

const MESSAGE_ACTION_WINDOW_MS = 2 * 60 * 1000;

function isWithinActionWindow(message: ProjectChatMessage): boolean {
  const createdAt = Date.parse(message.createdAt);
  return !Number.isNaN(createdAt) && Date.now() - createdAt <= MESSAGE_ACTION_WINDOW_MS;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProjectChatSection({ projectId }: { projectId: string }) {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.accessToken);
  const {
    messages,
    loading,
    sending,
    connected,
    configured,
    error,
    sendMessage,
    editMessage,
    deleteMessage,
    refreshMessages,
  } = useProjectChat(projectId);

  const [draft, setDraft] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<{
    message: ProjectChatMessage;
    top: number;
    left: number;
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Fixed-position menu must close on scroll/resize, otherwise it would
  // stay behind while the button it belongs to scrolls away.
  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', close, { capture: true });
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('resize', close);
    };
  }, [openMenu]);

  const openMenuFor = (
    message: ProjectChatMessage,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    if (openMenu?.message.id === message.id) {
      setOpenMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 176;
    const canEditMessage =
      Boolean(message.body) && isWithinActionWindow(message);
    const estimatedHeight = canEditMessage ? 96 : 56;
    const left = Math.max(
      8,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
    );
    const top =
      rect.bottom + 6 + estimatedHeight <= window.innerHeight - 8
        ? rect.bottom + 6
        : Math.max(8, rect.top - estimatedHeight - 6);
    setOpenMenu({ message, top, left });
  };

  const startEdit = (message: ProjectChatMessage) => {
    setOpenMenu(null);
    setEditingId(message.id);
    setEditDraft(message.body);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft('');
  };

  const handleSaveEdit = async (messageId: string) => {
    if (!editDraft.trim() || savingEdit) return;
    setSavingEdit(true);
    const ok = await editMessage(messageId, editDraft);
    setSavingEdit(false);
    if (ok) cancelEdit();
  };

  const handleDelete = async (message: ProjectChatMessage) => {
    setOpenMenu(null);
    const withinWindow = isWithinActionWindow(message);
    const description = withinWindow
      ? 'This message will be removed for everyone.'
      : 'This message will be replaced with “This message was deleted”.';
    if (!window.confirm(`Delete this message?\n${description}`)) return;
    setDeletingId(message.id);
    const ok = await deleteMessage(message.id);
    setDeletingId(null);
    if (ok && editingId === message.id) cancelEdit();
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;

    const oversized = selected.filter((f) => f.size > 10 * 1024 * 1024);
    if (oversized.length > 0) {
      toast.error('File too large', 'Each attached file must be 10 MB or smaller.');
    }

    const valid = selected.filter((f) => f.size <= 10 * 1024 * 1024);
    setPendingFiles((prev) => [...prev, ...valid].slice(0, 5));
    e.target.value = '';
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!draft.trim() && pendingFiles.length === 0) || sending) return;
    const ok = await sendMessage(draft, pendingFiles);
    if (ok) {
      setDraft('');
      setPendingFiles([]);
    }
  };

  const handleAttachmentAction = async (file: ProjectFileRecord, preview: boolean) => {
    setDownloadingId(file.id);
    try {
      if (preview && isPreviewableFile(file.mimeType)) {
        await openProjectFilePreview(projectId, file, token);
      } else {
        await downloadProjectFile(projectId, file, token);
      }
    } catch (err) {
      toast.error('File download failed', err instanceof Error ? err.message : 'Unable to fetch file');
    } finally {
      setDownloadingId(null);
    }
  };

  const canSend = (Boolean(draft.trim()) || pendingFiles.length > 0) && !sending;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <MessageSquare size={18} color="#4F46E5" />
          <div>
            <h2 style={{ margin: 0, fontSize: 18, color: '#1B1D2A' }}>Project Chat</h2>
            <div style={{ fontSize: 12, color: '#6A6E85' }}>
              Real-time discussion and shared attachments for project members
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 600,
              background: connected ? '#DCFCE7' : '#F3F4F6',
              color: connected ? '#166534' : '#4B5563',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: connected ? '#16A34A' : '#9CA3AF',
              }}
            />
            {connected
              ? 'Live (Ably)'
              : configured === false
                ? 'Sync on refresh'
                : 'Connecting…'}
          </span>

          <button
            type="button"
            className="btn-ghost"
            onClick={() => void refreshMessages()}
            style={{ minHeight: 34, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      <div
        onScroll={() => setOpenMenu(null)}
        style={{
          background: '#F9FAFB',
          border: '1px solid #E7E5E0',
          borderRadius: 14,
          padding: 16,
          minHeight: 320,
          maxHeight: 480,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {loading ? (
          <ChatMessagesSkeleton count={4} />
        ) : messages.length === 0 ? (
          <div
            style={{
              margin: 'auto',
              textAlign: 'center',
              color: '#6A6E85',
              padding: 24,
              maxWidth: 340,
            }}
          >
            <div style={{ fontWeight: 600, color: '#1B1D2A', marginBottom: 4 }}>
              No messages yet
            </div>
            <div style={{ fontSize: 13 }}>
              Start the conversation to share it with your project team.
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const own = msg.sender.id === user?.id;
            const isDeleted = Boolean(msg.deletedAt);
            const isEditing = editingId === msg.id;
            return (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  justifyContent: own ? 'flex-end' : 'flex-start',
                  alignItems: 'flex-end',
                  gap: 10,
                }}
              >
                {!own && (
                  <div
                    title={msg.sender.name}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 999,
                      background: '#E0E7FF',
                      color: '#3730A3',
                      fontSize: 11,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getInitials(msg.sender.name)}
                  </div>
                )}

                <div
                  style={{
                    maxWidth:
                      own && !isDeleted && !isEditing ? 'calc(72% - 38px)' : '72%',
                    minWidth: 0,
                    background: isDeleted ? '#F3F4F6' : own ? '#4F46E5' : '#FFFFFF',
                    color: isDeleted ? '#6A6E85' : own ? '#FFFFFF' : '#1B1D2A',
                    border: own && !isDeleted ? 'none' : '1px solid #E7E5E0',
                    borderRadius: 14,
                    padding: '10px 14px',
                    display: 'grid',
                    gap: 6,
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  {!own && (
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#4F46E5' }}>
                      {msg.sender.name}
                    </div>
                  )}

                  {isDeleted ? (
                    <div style={{ fontSize: 14, fontStyle: 'italic', lineHeight: 1.5 }}>
                      This message was deleted
                    </div>
                  ) : isEditing ? (
                    <div style={{ display: 'grid', gap: 8, minWidth: 260 }}>
                      <textarea
                        autoFocus
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleSaveEdit(msg.id);
                          }
                          if (e.key === 'Escape') cancelEdit();
                        }}
                        rows={2}
                        disabled={savingEdit}
                        aria-label="Edit message"
                        style={{
                          width: '100%',
                          border: '1px solid rgba(255,255,255,0.5)',
                          borderRadius: 8,
                          outline: 'none',
                          resize: 'vertical',
                          fontSize: 14,
                          fontFamily: 'inherit',
                          padding: '7px 9px',
                          background: 'rgba(255,255,255,0.14)',
                          color: '#FFFFFF',
                        }}
                      />
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={cancelEdit}
                          disabled={savingEdit}
                          style={{ minHeight: 30, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, color: '#FFFFFF' }}
                        >
                          <X size={13} /> Cancel
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void handleSaveEdit(msg.id)}
                          disabled={savingEdit || !editDraft.trim()}
                          style={{ minHeight: 30, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <Check size={13} /> {savingEdit ? 'Saving…' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {msg.body ? (
                        <div style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                          {msg.body}
                        </div>
                      ) : null}
                    </>
                  )}

                  {!isDeleted && !isEditing && msg.attachments && msg.attachments.length > 0 && (
                    <div style={{ display: 'grid', gap: 6, marginTop: 2 }}>
                      {msg.attachments.map((file) => (
                        <div
                          key={file.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '7px 10px',
                            borderRadius: 10,
                            background: own ? 'rgba(255,255,255,0.14)' : '#F3F4F6',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => void handleAttachmentAction(file, true)}
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: 0,
                              color: 'inherit',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              textAlign: 'left',
                              minWidth: 0,
                              flex: 1,
                            }}
                          >
                            <FileIcon size={15} />
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 12,
                                  fontWeight: 600,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {file.originalName}
                              </div>
                              <div style={{ fontSize: 11, opacity: 0.8 }}>
                                {formatFileSize(file.sizeBytes)}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            aria-label={`Download ${file.originalName}`}
                            disabled={downloadingId === file.id}
                            onClick={() => void handleAttachmentAction(file, false)}
                            style={{
                              border: 0,
                              background: 'transparent',
                              color: 'inherit',
                              cursor: 'pointer',
                              padding: 4,
                              display: 'flex',
                              alignItems: 'center',
                            }}
                          >
                            <Download size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div
                    style={{
                      fontSize: 10,
                      opacity: own ? 0.78 : 0.6,
                      textAlign: own ? 'right' : 'left',
                    }}
                  >
                    {formatMessageTime(msg.createdAt)}
                    {msg.editedAt && !isDeleted ? ' · edited' : ''}
                  </div>
                </div>

                {own && !isDeleted && !isEditing && (
                  <button
                    type="button"
                    aria-label="Message options"
                    aria-haspopup="menu"
                    aria-expanded={openMenu?.message.id === msg.id}
                    onClick={(e) => openMenuFor(msg, e)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      alignSelf: 'center',
                      width: 28,
                      height: 28,
                      borderRadius: 999,
                      border: 0,
                      background:
                        openMenu?.message.id === msg.id ? '#EEF2FF' : 'transparent',
                      color: '#6A6E85',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <MoreVertical size={16} />
                  </button>
                )}
              </div>
            );
          })
        )}
        <div ref={feedEndRef} />
      </div>

      {openMenu && (
        <>
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setOpenMenu(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 40,
              background: 'transparent',
              border: 0,
              padding: 0,
              cursor: 'default',
            }}
          />
          <div
            role="menu"
            aria-label="Message options"
            style={{
              position: 'fixed',
              top: openMenu.top,
              left: openMenu.left,
              zIndex: 41,
              width: 176,
              display: 'grid',
              gap: 2,
              background: '#FFFFFF',
              border: '1px solid #E7E5E0',
              borderRadius: 10,
              boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
              padding: 6,
            }}
          >
            {Boolean(openMenu.message.body) && isWithinActionWindow(openMenu.message) && (
              <button
                type="button"
                role="menuitem"
                onClick={() => startEdit(openMenu.message)}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#F3F4F6';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#1B1D2A',
                  background: 'transparent',
                  border: 0,
                  borderRadius: 8,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <Pencil size={14} /> Edit message
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              disabled={deletingId === openMenu.message.id}
              onClick={() => void handleDelete(openMenu.message)}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#FEF2F2';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 10px',
                fontSize: 13,
                fontWeight: 600,
                color: '#B91C1C',
                background: 'transparent',
                border: 0,
                borderRadius: 8,
                cursor: deletingId === openMenu.message.id ? 'wait' : 'pointer',
                textAlign: 'left',
              }}
            >
              <Trash2 size={14} />{' '}
              {deletingId === openMenu.message.id ? 'Deleting…' : 'Delete message'}
            </button>
          </div>
        </>
      )}

      {error ? (
        <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>
      ) : null}

      {pendingFiles.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {pendingFiles.map((file, idx) => (
            <span
              key={`${file.name}-${idx}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 10px',
                borderRadius: 999,
                background: '#EEF2FF',
                color: '#3730A3',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <FileIcon size={13} />
              {file.name} ({formatFileSize(file.size)})
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() =>
                  setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                }
                style={{
                  border: 0,
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 0,
                  color: '#4338CA',
                  display: 'flex',
                }}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSend(e)}
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'flex-end',
          background: '#FFFFFF',
          border: '1px solid #DDDBD3',
          borderRadius: 12,
          padding: 10,
        }}
      >
        {/* Attach is disabled until the file-upload flow is functional again. */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          disabled
          style={{ display: 'none' }}
          onChange={handleFilePick}
        />

        <button
          type="button"
          className="btn-ghost"
          aria-label="Attach files to chat"
          title="File attachments are currently unavailable"
          disabled
          onClick={() => fileInputRef.current?.click()}
          style={{
            minHeight: 40,
            padding: '0 10px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 13,
            opacity: 0.5,
            cursor: 'not-allowed',
          }}
        >
          <Paperclip size={16} /> Attach
        </button>

        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          rows={2}
          disabled={sending}
          placeholder="Write a message to your project team... (Enter to send, Shift+Enter for new line)"
          style={{
            flex: 1,
            border: 0,
            outline: 'none',
            resize: 'vertical',
            minHeight: 40,
            maxHeight: 140,
            fontSize: 14,
            fontFamily: 'inherit',
            padding: '8px 4px',
            background: 'transparent',
            color: '#1B1D2A',
          }}
        />

        <button
          type="submit"
          className="btn-primary"
          disabled={!canSend}
          style={{
            minHeight: 40,
            padding: '0 16px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Send size={15} /> {sending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </div>
  );
}
