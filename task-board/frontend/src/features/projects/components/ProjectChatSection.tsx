import { useEffect, useMemo, useRef, useState } from 'react';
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
import { Modal } from '../../../components/ui/Modal';
import { MentionTextarea, type MentionUser } from '../../../components/ui/MentionTextarea';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectMembersApi } from '../api/project.api';
import { organizationMemberApi } from '../../organizations/api/organization-member.api';
import { useProjectChat } from '../hooks/useProjectChat';
import {
  downloadProjectFile,
  formatFileSize,
  isPreviewableFile,
  openProjectFilePreview,
} from '../utils/project-file.utils';
import type { ProjectChatMessage, ProjectFileRecord, ProjectMember } from '../types/project.types';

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

function renderMessageWithMentions(body: string, own: boolean) {
  const parts = body.split(/((?:^|[\s([{"'])@[a-zA-Z0-9._-]+)/g);
  return parts.map((part, idx) => {
    const match = part.match(/^([\s([{"']?)(@[a-zA-Z0-9._-]+)$/);
    if (match) {
      return (
        <span key={idx}>
          {match[1]}
          <span className={`tb-mention-chip${own ? ' is-on-dark' : ''}`}>
            {match[2]}
          </span>
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ProjectChatSection({
  projectId,
  organizationId,
  isPersonal = false,
  preloadedMembers,
}: {
  projectId: string;
  organizationId?: string;
  isPersonal?: boolean;
  preloadedMembers?: ProjectMember[];
}) {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.accessToken);
  const currentProjectMember = preloadedMembers?.find(
    (member) => member.userId === user?.id,
  );
  const canCreateMessages = isPersonal
    ? Boolean(currentProjectMember?.canCreate)
    : !currentProjectMember || currentProjectMember.role !== 'Viewer';
  const canEditMessages = isPersonal
    ? Boolean(currentProjectMember?.canEdit)
    : !currentProjectMember || currentProjectMember.role !== 'Viewer';
  const canDeleteMessages = isPersonal
    ? Boolean(currentProjectMember?.canDelete)
    : !currentProjectMember || currentProjectMember.role !== 'Viewer';
  const [fetchedMembers, setFetchedMembers] = useState<MentionUser[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const merged = new Map<string, MentionUser>();
      for (const m of preloadedMembers ?? []) {
        const id = m.user?.id || m.userId;
        if (id && m.user) {
          merged.set(id, {
            id,
            name: m.user.name,
            email: m.user.email,
          });
        }
      }

      const [projectRes, orgRes] = await Promise.allSettled([
        projectMembersApi.list(projectId, { page: 1, limit: 100 }, token),
        !isPersonal && organizationId
          ? organizationMemberApi.list(organizationId, { page: 1, limit: 100 }, token)
          : Promise.resolve(null),
      ]);

      if (projectRes.status === 'fulfilled' && projectRes.value) {
        for (const m of projectRes.value.data) {
          const id = m.user?.id || m.userId;
          if (id && m.user) {
            merged.set(id, {
              id,
              name: m.user.name,
              email: m.user.email,
            });
          }
        }
      }

      if (orgRes.status === 'fulfilled' && orgRes.value) {
        for (const m of orgRes.value.data) {
          if (m.userId && !merged.has(m.userId)) {
            merged.set(m.userId, {
              id: m.userId,
              name: m.name,
              email: m.email,
            });
          }
        }
      }

      if (!cancelled) {
        setFetchedMembers(Array.from(merged.values()));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, organizationId, isPersonal, preloadedMembers, token]);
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

  const mentionMembers = useMemo<MentionUser[]>(() => {
    const map = new Map<string, MentionUser>();
    for (const m of fetchedMembers) {
      if (m.id) map.set(m.id, m);
    }
    for (const m of preloadedMembers ?? []) {
      const id = m.user?.id || m.userId;
      if (id && m.user && !map.has(id)) {
        map.set(id, { id, name: m.user.name, email: m.user.email });
      }
    }
    for (const msg of messages) {
      if (msg.sender?.id && !map.has(msg.sender.id)) {
        map.set(msg.sender.id, {
          id: msg.sender.id,
          name: msg.sender.name,
          email: msg.sender.email,
        });
      }
    }
    return Array.from(map.values());
  }, [fetchedMembers, preloadedMembers, messages]);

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
  const [pendingDelete, setPendingDelete] = useState<ProjectChatMessage | null>(null);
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
      canEditMessages && Boolean(message.body) && isWithinActionWindow(message);
    const estimatedHeight = (canEditMessage ? 40 : 0) + (canDeleteMessages ? 56 : 0);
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

  const handleDelete = (message: ProjectChatMessage) => {
    setOpenMenu(null);
    setPendingDelete(message);
  };

  const confirmDelete = async () => {
    const message = pendingDelete;
    if (!message || deletingId) return;
    setDeletingId(message.id);
    const ok = await deleteMessage(message.id);
    setDeletingId(null);
    setPendingDelete(null);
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
    if (!canCreateMessages || (!draft.trim() && pendingFiles.length === 0) || sending) return;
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

  const canSend =
    canCreateMessages &&
    (Boolean(draft.trim()) || pendingFiles.length > 0) &&
    !sending;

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
          <MessageSquare size={18} color="#5E4AE8" />
          <div>
            <h2 style={{ margin: 0, fontSize: 18, color: '#181A2C' }}>Project Chat</h2>
            <div style={{ fontSize: 12, color: '#6C7090' }}>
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
          border: '1px solid #E6E2F5',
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
              color: '#6C7090',
              padding: 24,
              maxWidth: 340,
            }}
          >
            <div style={{ fontWeight: 600, color: '#181A2C', marginBottom: 4 }}>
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
                    background: isDeleted ? '#F3F4F6' : own ? '#5E4AE8' : '#FFFFFF',
                    color: isDeleted ? '#6C7090' : own ? '#FFFFFF' : '#181A2C',
                    border: own && !isDeleted ? 'none' : '1px solid #E6E2F5',
                    borderRadius: 14,
                    padding: '10px 14px',
                    display: 'grid',
                    gap: 6,
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  {!own && (
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#5E4AE8' }}>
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
                          {renderMessageWithMentions(msg.body, own)}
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

                {own &&
                  !isDeleted &&
                  !isEditing &&
                  (canEditMessages || canDeleteMessages) && (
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
                      color: '#6C7090',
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
              border: '1px solid #E6E2F5',
              borderRadius: 10,
              boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
              padding: 6,
            }}
          >
            {canEditMessages &&
              Boolean(openMenu.message.body) &&
              isWithinActionWindow(openMenu.message) && (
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
                    color: '#181A2C',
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
            {canDeleteMessages && (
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
            )}
          </div>
        </>
      )}

      {error ? (
        <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>
      ) : null}
      {!canCreateMessages && (
        <div style={{ color: '#6C7090', fontSize: 12 }}>
          You don't have permission to send messages in this project.
        </div>
      )}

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
                  color: '#4E37D6',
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
          border: '1px solid #DCD7EE',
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

        <MentionTextarea
          value={draft}
          onChange={setDraft}
          members={mentionMembers}
          currentUserId={user?.id}
          onSubmitKey={() => void handleSend()}
          preferUp
          rows={2}
          disabled={sending || !canCreateMessages}
          aria-label="Message project team"
          placeholder="Write a message… Type @ to mention a teammate (Enter to send)"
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
            color: '#181A2C',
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

      <Modal
        open={Boolean(pendingDelete)}
        title="Delete message?"
        onClose={() => {
          if (!deletingId) setPendingDelete(null);
        }}
        maxWidth={420}
      >
        {pendingDelete && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 38,
                  height: 38,
                  flex: 'none',
                  borderRadius: 12,
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Trash2 size={17} />
              </span>
              <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, color: '#4A4E6C', lineHeight: 1.5 }}>
                  {isWithinActionWindow(pendingDelete)
                    ? 'This message will be permanently removed for everyone in this project chat.'
                    : 'This message will be replaced with “This message was deleted”.'}
                </div>
                {pendingDelete.body && (
                  <div
                    style={{
                      padding: '8px 11px',
                      borderRadius: 10,
                      background: '#F6F4FF',
                      border: '1px solid #E6E2F5',
                      fontSize: 13,
                      color: '#181A2C',
                      overflowWrap: 'anywhere',
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {pendingDelete.body}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn-ghost"
                disabled={Boolean(deletingId)}
                onClick={() => setPendingDelete(null)}
                style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => void confirmDelete()}
                style={{
                  minHeight: 38,
                  padding: '0 16px',
                  fontSize: 13,
                  fontWeight: 600,
                  borderRadius: 999,
                  border: 0,
                  background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
                  color: '#FFFFFF',
                  boxShadow: '0 6px 16px rgba(220, 38, 38, 0.28)',
                  cursor: deletingId ? 'wait' : 'pointer',
                  opacity: deletingId ? 0.7 : 1,
                }}
              >
                {deletingId ? 'Deleting…' : 'Delete message'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
