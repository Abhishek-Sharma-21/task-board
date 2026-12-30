import { useNavigate } from 'react-router-dom';
import type { Project, ProjectPriority, ProjectStatus } from '../types/project.types';

interface ProjectCardProps {
  project: Project;
  canManage: boolean;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
}

function getProjectRoute(project: Project): string {
  if (project.workspaceType === 'PERSONAL') {
    return `/personal/projects/${project.id}`;
  }
  return `/organizations/${project.organizationId}/projects/${project.id}`;
}

const statusStyles: Record<ProjectStatus, { bg: string; color: string }> = {
  Planning: { bg: '#E0E7FF', color: '#3730A3' },
  Active: { bg: '#DCFCE7', color: '#166534' },
  'On Hold': { bg: '#FEF3C7', color: '#92400E' },
  Completed: { bg: '#DBEAFE', color: '#1D4ED8' },
  Cancelled: { bg: '#FEE2E2', color: '#991B1B' },
};

const priorityStyles: Record<ProjectPriority, { bg: string; color: string }> = {
  Low: { bg: '#ECFCCB', color: '#3F6212' },
  Medium: { bg: '#FEF9C3', color: '#854D0E' },
  High: { bg: '#FFEDD5', color: '#9A3412' },
  Urgent: { bg: '#FEE2E2', color: '#991B1B' },
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

export function ProjectCard({ project, canManage, onEdit, onDelete }: ProjectCardProps) {
  const navigate = useNavigate();
  const status = statusStyles[project.status];
  const priority = priorityStyles[project.priority];
  const projectRoute = getProjectRoute(project);

  return (
    <article className="tb-project-card" style={{ padding: 16, gap: 10, minHeight: 188 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <button
          type="button"
          onClick={() => navigate(projectRoute)}
          style={{ width: '100%', minWidth: 0, border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}
        >
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.3, color: '#181A2C', wordBreak: 'break-word' }}>
            {project.name}
          </h3>
          <p
            style={{
              margin: '5px 0 0',
              fontSize: 13,
              lineHeight: 1.45,
              color: '#4A4E6C',
              minHeight: 38,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {project.description || 'No description'}
          </p>
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: status.bg, color: status.color }}>
          {project.status}
        </span>
        <span style={{ fontSize: 11.5, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: priority.bg, color: priority.color }}>
          {project.priority}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12, color: '#6C7090' }}>
        <div><span style={{ fontWeight: 600, color: '#4A4E6C' }}>Start:</span> {formatDate(project.startDate)}</div>
        <div><span style={{ fontWeight: 600, color: '#4A4E6C' }}>Due:</span> {formatDate(project.dueDate)}</div>
      </div>

      {canManage && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 'auto', paddingTop: 2 }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => navigate(projectRoute)}
            style={{ minHeight: 32, padding: '0 11px', fontSize: 12.5, borderRadius: 9 }}
          >
            Open
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onEdit(project)}
            style={{ minHeight: 32, padding: '0 11px', fontSize: 12.5, borderRadius: 9 }}
          >
            Edit
          </button>
          <button
            type="button"
            className="tb-btn-danger-soft"
            onClick={() => onDelete(project)}
            style={{ minHeight: 32, padding: '0 11px', fontSize: 12.5, borderRadius: 9 }}
          >
            Delete
          </button>
        </div>
      )}
    </article>
  );
}
