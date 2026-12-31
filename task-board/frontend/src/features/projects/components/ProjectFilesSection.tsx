import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  File as FileIcon,
  FileImage,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Pagination } from '../../../components/ui/Pagination';
import { ProjectFilesSkeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../store/toast.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectFilesApi } from '../api/project-chat.api';
import type { ProjectFileRecord } from '../types/project.types';
import {
  downloadProjectFile,
  formatFileSize,
  isPreviewableFile,
  openProjectFilePreview,
} from '../utils/project-file.utils';

function formatUploadedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function renderFileIcon(mimeType: string) {
  const lower = (mimeType || '').toLowerCase();
  if (lower.startsWith('image/')) {
    return <FileImage size={18} color="#5E4AE8" />;
  }
  if (lower.includes('pdf') || lower.startsWith('text/')) {
    return <FileText size={18} color="#0D9488" />;
  }
  return <FileIcon size={18} color="#475569" />;
}

interface ProjectFilesSectionProps {
  projectId: string;
  canManageFiles?: boolean;
  canUploadFiles?: boolean;
  canDeleteFiles?: boolean;
  isPersonal?: boolean;
}

export function ProjectFilesSection({
  projectId,
  canManageFiles = false,
  canUploadFiles = canManageFiles,
  canDeleteFiles = canManageFiles,
  isPersonal = false,
}: ProjectFilesSectionProps) {
  const token = useAuthStore((s) => s.accessToken);
  const currentUserId = useAuthStore((s) => s.user?.id ?? null);

  const [files, setFiles] = useState<ProjectFileRecord[]>([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const fetchFiles = useCallback(
    async (page = pagination.page, searchQuery = search) => {
      if (!token || !projectId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await projectFilesApi.list(
          projectId,
          { page, limit: pagination.limit, search: searchQuery },
          token,
        );
        setFiles(res.data);
        setPagination(res.pagination);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load files');
      } finally {
        setLoading(false);
      }
    },
    [projectId, token, pagination.limit, pagination.page, search],
  );

  useEffect(() => {
    void fetchFiles(1, search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, token]);

  const handleUploadFiles = async (selectedFiles: File[]) => {
    if (selectedFiles.length === 0 || !token) return;

    const oversized = selectedFiles.filter((f) => f.size > 10 * 1024 * 1024);
    if (oversized.length > 0) {
      toast.error('File too large', 'Files must be 10 MB or smaller.');
    }

    const valid = selectedFiles.filter((f) => f.size <= 10 * 1024 * 1024);
    if (valid.length === 0) return;

    setUploading(true);
    setError(null);
    try {
      for (const file of valid) {
        await projectFilesApi.upload(projectId, file, token);
      }
      toast.success(
        'Uploaded',
        valid.length === 1 ? `${valid[0].name} uploaded` : `${valid.length} files uploaded`,
      );
      await fetchFiles(1, search);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setError(msg);
      toast.error('Upload failed', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (file: ProjectFileRecord) => {
    if (!token) return;
    setBusyId(file.id);
    try {
      await projectFilesApi.remove(projectId, file.id, token);
      toast.success('File deleted', file.originalName);
      await fetchFiles(pagination.page, search);
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : 'Could not delete file');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (file: ProjectFileRecord, preview: boolean) => {
    setBusyId(file.id);
    try {
      if (preview && isPreviewableFile(file.mimeType)) {
        await openProjectFilePreview(projectId, file, token);
      } else {
        await downloadProjectFile(projectId, file, token);
      }
    } catch (err) {
      toast.error('Download failed', err instanceof Error ? err.message : 'Could not download file');
    } finally {
      setBusyId(null);
    }
  };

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
          <FolderOpen size={18} color="#5E4AE8" />
          <div>
            <h2 style={{ margin: 0, fontSize: 18, color: '#181A2C' }}>
              Project Files ({pagination.total})
            </h2>
            <div style={{ fontSize: 12, color: '#6C7090' }}>
              Documents, images, and attachments shared in this project or its chat
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#6C7090',
              }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                const next = e.target.value;
                setSearch(next);
                void fetchFiles(1, next);
              }}
              placeholder="Search files..."
              style={{
                minHeight: 38,
                padding: '6px 12px 6px 30px',
                borderRadius: 10,
                border: '1px solid #DCD7EE',
                fontSize: 13,
              }}
            />
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              e.target.value = '';
              void handleUploadFiles(list);
            }}
          />

          {canUploadFiles && <button
            type="button"
            className="btn-primary"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            style={{
              minHeight: 38,
              padding: '0 14px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Upload size={15} /> {uploading ? 'Uploading…' : 'Upload File'}
          </button>}
        </div>
      </div>

      {canUploadFiles && <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const dropped = Array.from(e.dataTransfer.files ?? []);
          void handleUploadFiles(dropped);
        }}
        style={{
          border: `1.5px dashed ${dragActive ? '#5E4AE8' : '#D5D2CA'}`,
          background: dragActive ? '#EEF2FF' : '#FAF9F6',
          borderRadius: 12,
          padding: '14px 18px',
          textAlign: 'center',
          fontSize: 13,
          color: '#6C7090',
        }}
      >
        Drag &amp; drop files here or click <strong>Upload File</strong> (up to 10 MB per file)
      </div>}

      {error ? <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div> : null}

      {loading ? (
        <ProjectFilesSkeleton count={4} />
      ) : files.length === 0 ? (
        <div
          style={{
            border: '1px solid #E6E2F5',
            borderRadius: 12,
            padding: 32,
            textAlign: 'center',
            color: '#6C7090',
            fontSize: 14,
          }}
        >
          {search.trim()
            ? `No files match "${search}".`
            : 'No files uploaded yet. Upload files here to share them with your project team.'}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {files.map((file) => {
            const canDelete =
              isPersonal
                ? canDeleteFiles
                : canManageFiles || (currentUserId && file.uploadedBy.id === currentUserId);
            const isBusy = busyId === file.id;

            return (
              <div
                key={file.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  padding: '12px 14px',
                  border: '1px solid #E6E2F5',
                  borderRadius: 12,
                  background: '#FFFFFF',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      background: '#F3F4F6',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {renderFileIcon(file.mimeType)}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: '#181A2C',
                          wordBreak: 'break-word',
                        }}
                      >
                        {file.originalName}
                      </span>
                      {file.messageId && (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: '#EEF2FF',
                            color: '#4E37D6',
                          }}
                        >
                          Shared in Chat
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: '#6C7090', marginTop: 2 }}>
                      {formatFileSize(file.sizeBytes)} • Uploaded by {file.uploadedBy.name} on{' '}
                      {formatUploadedAt(file.createdAt)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isPreviewableFile(file.mimeType) && (
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={isBusy}
                      onClick={() => void handleDownload(file, true)}
                      style={{
                        minHeight: 34,
                        padding: '0 10px',
                        fontSize: 12,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <ExternalLink size={13} /> Preview
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={isBusy}
                    onClick={() => void handleDownload(file, false)}
                    style={{
                      minHeight: 34,
                      padding: '0 10px',
                      fontSize: 12,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <Download size={13} /> Download
                  </button>

                  {canDelete && (
                    <button
                      type="button"
                      className="btn-ghost"
                      aria-label={`Delete ${file.originalName}`}
                      disabled={isBusy}
                      onClick={() => void handleDelete(file)}
                      style={{
                        minHeight: 34,
                        padding: '0 10px',
                        fontSize: 12,
                        color: '#DC2626',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          pageSize={pagination.limit}
          onPageChange={(nextPage) => void fetchFiles(nextPage, search)}
        />
      )}
    </div>
  );
}
