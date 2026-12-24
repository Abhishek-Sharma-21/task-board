import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  LayoutGrid,
} from 'lucide-react';
import {
  PRIORITY_CONFIG,
  formatShortDate,
} from '../../tasks/components/task-ui.utils';
import type { AiProjectResult } from '../types/ai.types';

function buildProjectPath(project: AiProjectResult): string | null {
  if (project.workspaceType === 'PERSONAL') {
    return `/personal/projects/${project.projectId}`;
  }
  if (project.organizationId) {
    return `/organizations/${project.organizationId}/projects/${project.projectId}`;
  }
  return null;
}

export function AiProjectResultCard({
  project,
}: {
  project: AiProjectResult;
}) {
  const priorityCfg = project.priority
    ? PRIORITY_CONFIG[project.priority]
    : null;
  const projectPath = buildProjectPath(project);
  const dueDate = project.dueDate ? new Date(project.dueDate) : null;
  const hasValidDueDate = Boolean(
    dueDate && !Number.isNaN(dueDate.getTime()),
  );

  return (
    <article className="ai-task-card">
      <div className="ai-task-card-head">
        <div className="ai-task-title-wrap">
          <span className="ai-task-icon" aria-hidden="true">
            <FolderKanban size={14} />
          </span>
          <h4 className="ai-task-title">{project.projectName}</h4>
        </div>
        {priorityCfg && (
          <span
            className="ai-badge"
            style={{ color: priorityCfg.color, backgroundColor: priorityCfg.bg }}
          >
            {priorityCfg.label}
          </span>
        )}
      </div>

      {project.description && (
        <p className="ai-project-description">{project.description}</p>
      )}

      <div className="ai-task-meta">
        <span className="ai-status-pill ai-project-status">
          {project.status}
        </span>

        {project.organizationName && (
          <span className="ai-task-meta-item">
            <Building2 size={13} aria-hidden="true" />
            {project.organizationName}
          </span>
        )}

        {typeof project.taskCount === 'number' && (
          <span className="ai-task-meta-item">
            <CheckSquare size={13} aria-hidden="true" />
            {project.taskCount} {project.taskCount === 1 ? 'task' : 'tasks'}
          </span>
        )}

        {typeof project.boardCount === 'number' && (
          <span className="ai-task-meta-item">
            <LayoutGrid size={13} aria-hidden="true" />
            {project.boardCount} {project.boardCount === 1 ? 'board' : 'boards'}
          </span>
        )}

        {hasValidDueDate && dueDate && (
          <span className="ai-task-meta-item">
            <CalendarDays size={13} aria-hidden="true" />
            {formatShortDate(project.dueDate)}
          </span>
        )}
      </div>

      {projectPath && (
        <div className="ai-task-card-foot">
          <Link
            to={projectPath}
            className="ai-task-link"
            aria-label={`Open ${project.projectName} project`}
          >
            Open project
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </div>
      )}
    </article>
  );
}
