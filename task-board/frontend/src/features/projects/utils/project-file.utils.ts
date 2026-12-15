import { projectFilesApi } from '../api/project-chat.api';
import type { ProjectFileRecord } from '../types/project.types';

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function isPreviewableFile(mimeType: string): boolean {
  const lower = (mimeType || '').toLowerCase();
  return lower.startsWith('image/') || lower === 'application/pdf' || lower.startsWith('text/');
}

export async function downloadProjectFile(
  projectId: string,
  file: ProjectFileRecord,
  token: string | null,
): Promise<void> {
  const blob = await projectFilesApi.downloadBlob(projectId, file.id, false, token);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.originalName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function openProjectFilePreview(
  projectId: string,
  file: ProjectFileRecord,
  token: string | null,
): Promise<void> {
  const blob = await projectFilesApi.downloadBlob(projectId, file.id, true, token);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
