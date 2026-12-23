import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckSquare,
  FolderKanban,
} from 'lucide-react';
import {
  COLUMN_TYPE_CONFIG,
  PRIORITY_CONFIG,
  formatShortDate,
} from '../../tasks/components/task-ui.utils';
import type { AiTaskResult } from '../types/ai.types';

function buildBoardPath(result: AiTaskResult): string | null {
  if (!result.projectId || !result.boardId) return null;
  if (result.workspaceType === 'PERSONAL') {
    return `/personal/projects/${result.projectId}/board?boardId=${result.boardId}`;
  }
  if (result.organizationId) {
    return `/organizations/${result.organizationId}/projects/${result.projectId}/board?boardId=${result.boardId}`;
  }
  return null;
}

export function AiTaskResultCard({ result }: { result: AiTaskResult }) {
  const priorityCfg = result.priority ? PRIORITY_CONFIG[result.priority] : null;
  const statusCfg = result.status ? COLUMN_TYPE_CONFIG[result.status] : null;
  const boardPath = buildBoardPath(result);

  const dueDate = result.dueDate ? new Date(result.dueDate) : null;
  const hasValidDueDate = Boolean(dueDate && !Number.isNaN(dueDate.getTime()));
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const isOverdue = Boolean(
    hasValidDueDate &&
      result.status !== 'DONE' &&
      dueDate &&
      dueDate.getTime() < todayStart.getTime(),
  );

  const showOrganization =
    Boolean(result.organizationName) && result.workspaceType !== 'PERSONAL';

  return (
    <article className="ai-task-card">
      <div className="ai-task-card-head">
        <div className="ai-task-title-wrap">
          <span className="ai-task-icon" aria-hidden="true">
            <CheckSquare size={14} />
          </span>
          <h4 className="ai-task-title">{result.taskName}</h4>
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

      <div className="ai-task-meta">
        {statusCfg && (
          <span
            className="ai-status-pill"
            style={{ color: statusCfg.color, backgroundColor: statusCfg.bg }}
          >
            <span
              className="ai-status-dot"
              style={{ backgroundColor: statusCfg.color }}
              aria-hidden="true"
            />
            {statusCfg.label}
          </span>
        )}

        {result.projectName && (
          <span className="ai-task-meta-item">
            <FolderKanban size={13} aria-hidden="true" />
            {result.projectName}
          </span>
        )}

        {showOrganization && result.organizationName && (
          <span className="ai-task-meta-item">
            <Building2 size={13} aria-hidden="true" />
            {result.organizationName}
          </span>
        )}

        {hasValidDueDate && dueDate && (
          <span
            className={`ai-task-meta-item ai-task-due ${isOverdue ? 'is-overdue' : ''}`}
          >
            <CalendarDays size={13} aria-hidden="true" />
            {isOverdue ? 'Overdue · ' : ''}
            {formatShortDate(result.dueDate)}
          </span>
        )}
      </div>

      {boardPath && (
        <div className="ai-task-card-foot">
          <Link
            to={boardPath}
            className="ai-task-link"
            aria-label={`Open ${result.taskName} in board`}
          >
            Open board
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </div>
      )}
    </article>
  );
}
