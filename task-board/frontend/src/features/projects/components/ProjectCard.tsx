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
    <article
      style={{
        background: '#fff',
        border: '1px solid #E7E5E0',
        borderRadius: 14,
        padding: 18,
        display: 'grid',
        gap: 12,
        boxShadow: '0 1px 2px rgba(27,29,42,.04)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <button
          type="button"
          onClick={() => navigate(projectRoute)}
          style={{ minWidth: 0, border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}
        >
          <h3 style={{ margin: 0, fontSize: 17, lineHeight: 1.3, color: '#1B1D2A', wordBreak: 'break-word' }}>
            {project.name}
          </h3>
          <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.5, color: '#4A4E63', minHeight: 42 }}>
            {project.description || 'No description'}
          </p>
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: status.bg, color: status.color }}>
          {project.status}
        </span>
        <span style={{ fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: priority.bg, color: priority.color }}>
          {project.priority}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13, color: '#4A4E63' }}>
        <div><span style={{ fontWeight: 600 }}>Start:</span> {formatDate(project.startDate)}</div>
        <div><span style={{ fontWeight: 600 }}>Due:</span> {formatDate(project.dueDate)}</div>
      </div>

      {canManage && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => navigate(projectRoute)}
            style={{ minHeight: 34, padding: '0 12px', fontSize: 13 }}
          >
            Open
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onEdit(project)}
            style={{ minHeight: 34, padding: '0 12px', fontSize: 13 }}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(project)}
            style={{
              minHeight: 34,
              padding: '0 12px',
              fontSize: 13,
              borderRadius: 10,
              border: '1px solid #FECACA',
              background: '#FEF2F2',
              color: '#B91C1C',
              cursor: 'pointer',
            }}
          >
            Delete
          </button>
        </div>
      )}
    </article>
  );
}
