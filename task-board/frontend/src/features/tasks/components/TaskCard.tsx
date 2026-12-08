import { Calendar, Clock, GitBranch, GripVertical, Link2, UserPlus } from 'lucide-react';
import type { BoardColumnType } from '../../boards/types/board.types';
import type { Task } from '../types/task.types';
import {
  PRIORITY_CONFIG,
  formatEstimate,
  formatShortDate,
  getAvatarColor,
  getInitials,
  isTaskOverdue,
} from './task-ui.utils';

interface TaskCardProps {
  task: Task;
  columnType?: BoardColumnType;
  onClick?: () => void;
  onAssignClick?: () => void;
  dragHandleProps?: Record<string, unknown>;
  isDragging?: boolean;
}

/** Reusable Kanban / board task card displaying priority, labels, metadata, and assignees. */
export function TaskCard({
  task,
  columnType,
  onClick,
  onAssignClick,
  dragHandleProps,
  isDragging = false,
}: TaskCardProps) {
  const priorityStyle = PRIORITY_CONFIG[task.priority] ?? PRIORITY_CONFIG.Medium;
  const overdue = isTaskOverdue(task, columnType);
  const dueLabel = formatShortDate(task.dueDate);
  const estimateLabel = formatEstimate(task.estimateMinutes);

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className="card"
      style={{
        cursor: onClick ? 'pointer' : 'default',
        opacity: isDragging ? 0.55 : 1,
        border: overdue ? '1px solid #FECACA' : '1px solid #E7E5DF',
        transition: 'box-shadow 0.15s ease, transform 0.15s ease',
      }}
    >
      {/* Top bar: priority, labels, and optional drag handle */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
        <div className="tg" style={{ flex: 1, minWidth: 0 }}>
          <span
            className="t"
            style={{
              background: priorityStyle.bg,
              color: priorityStyle.color,
            }}
          >
            {priorityStyle.label}
          </span>
          {task.labels.map((label) => (
            <span
              key={label.id}
              className="t"
              style={{
                background: `${label.color}1F`,
                color: label.color,
                border: `1px solid ${label.color}40`,
              }}
            >
              {label.name}
            </span>
          ))}
        </div>
        {dragHandleProps && (
          <button
            type="button"
            aria-label={`Drag task ${task.title}`}
            onClick={(e) => e.stopPropagation()}
            {...dragHandleProps}
            style={{
              border: 0,
              background: 'transparent',
              color: '#9CA3AF',
              padding: 2,
              borderRadius: 6,
              display: 'inline-flex',
              alignItems: 'center',
              cursor: 'grab',
              flexShrink: 0,
            }}
          >
            <GripVertical size={15} />
          </button>
        )}
      </div>

      {/* Title & description */}
      <div>
        <h4 style={{ wordBreak: 'break-word' }}>{task.title}</h4>
        {task.description && (
          <p
            style={{
              margin: '6px 0 0',
              fontSize: 12,
              color: '#6A6E85',
              lineHeight: 1.45,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {task.description}
          </p>
        )}
      </div>

      {/* Footer: due date, estimate, subtasks, dependencies, assignees */}
      <div className="ft" style={{ flexWrap: 'wrap', gap: 8 }}>
        {dueLabel && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: overdue ? 600 : 500,
              color: overdue ? '#DC2626' : '#6A6E85',
              background: overdue ? '#FEF2F2' : 'transparent',
              padding: overdue ? '2px 6px' : 0,
              borderRadius: 6,
            }}
            title={overdue ? 'Overdue' : 'Due date'}
          >
            <Calendar size={12} />
            {dueLabel}
          </span>
        )}
        {estimateLabel && (
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}
            title="Estimate"
          >
            <Clock size={12} />
            {estimateLabel}
          </span>
        )}
        {task.subtasks.length > 0 && (
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}
            title="Subtasks"
          >
            <GitBranch size={12} />
            {task.subtasks.length}
          </span>
        )}
        {task.dependencies.length > 0 && (
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}
            title="Dependencies"
          >
            <Link2 size={12} />
            {task.dependencies.length}
          </span>
        )}

        {(task.assignees.length > 0 || onAssignClick) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
            {task.assignees.slice(0, 3).map((assignee, index) => (
              <span
                key={assignee.id}
                title={assignee.name}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: getAvatarColor(assignee.id),
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid #fff',
                  marginLeft: index > 0 ? -6 : 0,
                }}
              >
                {getInitials(assignee.name)}
              </span>
            ))}
            {task.assignees.length > 3 && (
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: '#E5E7EB',
                  color: '#374151',
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid #fff',
                  marginLeft: -6,
                }}
              >
                +{task.assignees.length - 3}
              </span>
            )}
            {onAssignClick && (
              <button
                type="button"
                aria-label={`Assign people to ${task.title}`}
                title="Assign person"
                onClick={(e) => {
                  e.stopPropagation();
                  onAssignClick();
                }}
                style={{
                  border: '1px dashed #D1D5DB',
                  background: '#FAF9F6',
                  color: '#4A4E63',
                  borderRadius: 999,
                  height: 24,
                  padding: task.assignees.length === 0 ? '0 8px' : '0 6px',
                  fontSize: 11,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <UserPlus size={11} />
                {task.assignees.length === 0 && <span>Assign</span>}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
