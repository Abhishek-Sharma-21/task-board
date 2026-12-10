import { useEffect, useState } from 'react';
import { CheckCircle2, GitBranch, Link2, Plus, Tag, Trash2, Users, X } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import type { BoardColumn } from '../../boards/types/board.types';
import type { ProjectMember } from '../../projects/types/project.types';
import { useTaskStore } from '../store/tasks.store';
import type { Task, TaskLabel, TaskPriority } from '../types/task.types';
import { COLOR_SWATCHES, formatShortDate, getAvatarColor, getInitials, toDateInputValue } from './task-ui.utils';

interface TaskDetailModalProps {
  task: Task | null;
  onClose: () => void;
  onSelectTask?: (taskId: string) => void;
  projectId: string;
  boardId: string;
  columns: BoardColumn[];
  allTasks: Task[];
  labels: TaskLabel[];
  members: ProjectMember[];
}

/** Rich task inspector modal for editing fields, assignees, labels, dependencies, and subtasks. */
export function TaskDetailModal({
  task,
  onClose,
  onSelectTask,
  projectId,
  boardId,
  columns,
  allTasks,
  labels,
  members,
}: TaskDetailModalProps) {
  const {
    updateTask,
    moveTask,
    deleteTask,
    assignTask,
    unassignTask,
    assignLabels,
    unassignLabel,
    createLabel,
    addDependency,
    removeDependency,
    createTask,
    updating,
    deleting,
    creating,
  } = useTaskStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [boardColumnId, setBoardColumnId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [estimateMinutes, setEstimateMinutes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedDependencyId, setSelectedDependencyId] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState(COLOR_SWATCHES[0]);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setBoardColumnId(task.boardColumnId);
    setPriority(task.priority);
    setStartDate(toDateInputValue(task.startDate));
    setDueDate(toDateInputValue(task.dueDate));
    setEstimateMinutes(task.estimateMinutes != null ? String(task.estimateMinutes) : '');
    setConfirmDelete(false);
    setSelectedDependencyId('');
    setSubtaskTitle('');
    setNewLabelName('');
    setNewLabelColor(COLOR_SWATCHES[0]);
    setSavedNotice(false);
  }, [task]);

  if (!task) return null;

  const assignedIds = new Set(task.assignees.map((a) => a.id));
  const unassignedMembers = members.filter((m) => !assignedIds.has(m.userId));
  const assignedLabelIds = new Set(task.labels.map((l) => l.id));
  const existingDependencyIds = new Set(task.dependencies.map((d) => d.dependsOnTaskId));
  const availableDependencies = allTasks.filter(
    (t) => t.id !== task.id && !existingDependencyIds.has(t.id),
  );
  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const parentTask = task.parentTaskId ? taskMap.get(task.parentTaskId) : null;

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const parsedEstimate = estimateMinutes.trim() ? Number(estimateMinutes) : null;
    if (boardColumnId && boardColumnId !== task.boardColumnId) {
      await moveTask(projectId, boardId, task.id, { boardColumnId });
    }
    const updated = await updateTask(projectId, boardId, task.id, {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      startDate: startDate || null,
      dueDate: dueDate || null,
      estimateMinutes:
        parsedEstimate !== null && !Number.isNaN(parsedEstimate) && parsedEstimate >= 0
          ? parsedEstimate
          : null,
    });
    if (updated) {
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    }
  };

  const handleToggleLabel = async (labelId: string) => {
    if (assignedLabelIds.has(labelId)) {
      await unassignLabel(projectId, boardId, task.id, labelId);
    } else {
      await assignLabels(projectId, boardId, task.id, { labelIds: [labelId] });
    }
  };

  const handleQuickCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabelName.trim();
    if (!trimmed) return;
    const created = await createLabel(projectId, boardId, {
      name: trimmed,
      color: newLabelColor,
    });
    if (created) {
      setNewLabelName('');
      await assignLabels(projectId, boardId, task.id, { labelIds: [created.id] });
    }
  };

  const handleAddAssignee = async (userId: string) => {
    if (!userId) return;
    await assignTask(projectId, boardId, task.id, { assignees: [{ userId }] });
  };

  const handleAddDependency = async () => {
    if (!selectedDependencyId) return;
    await addDependency(projectId, boardId, task.id, {
      dependsOnTaskId: selectedDependencyId,
    });
    setSelectedDependencyId('');
  };

  const handleCreateSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subtaskTitle.trim()) return;
    const created = await createTask(projectId, boardId, {
      title: subtaskTitle.trim(),
      boardColumnId: task.boardColumnId,
      parentTaskId: task.id,
      priority: 'Medium',
    });
    if (created) {
      setSubtaskTitle('');
    }
  };

  const handleDelete = async () => {
    const ok = await deleteTask(projectId, boardId, task.id);
    if (ok) onClose();
  };

  return (
    <Modal open={Boolean(task)} title="Task details" onClose={onClose} maxWidth={660}>
      <div style={{ display: 'grid', gap: 20 }}>
        {/* Status strip: parent link or completed indicator */}
        {(task.completedAt || parentTask) && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            {task.completedAt && (
              <span
                className="pill"
                style={{
                  background: '#D1FAE5',
                  color: '#047857',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <CheckCircle2 size={13} /> Completed {formatShortDate(task.completedAt)}
              </span>
            )}
            {parentTask && (
              <button
                type="button"
                className="pill"
                onClick={() => onSelectTask?.(parentTask.id)}
                style={{ border: 0, cursor: onSelectTask ? 'pointer' : 'default' }}
              >
                Subtask of: {parentTask.title}
              </button>
            )}
          </div>
        )}

        {/* Core fields form */}
        <form onSubmit={handleSaveDetails} style={{ display: 'grid', gap: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="detail-title">Title</label>
            <input
              id="detail-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={1}
              maxLength={200}
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="detail-desc">Description</label>
            <textarea
              id="detail-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Add description..."
              style={{ resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="detail-col">Column</label>
              <select
                id="detail-col"
                value={boardColumnId}
                onChange={(e) => setBoardColumnId(e.target.value)}
              >
                {columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="detail-priority">Priority</label>
              <select
                id="detail-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="detail-start">Start date</label>
              <input
                id="detail-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="detail-due">Due date</label>
              <input
                id="detail-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="detail-est">Estimate (min)</label>
              <input
                id="detail-est"
                type="number"
                min={0}
                step={15}
                value={estimateMinutes}
                onChange={(e) => setEstimateMinutes(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}>
            {savedNotice && (
              <span style={{ fontSize: 12, fontWeight: 600, color: '#047857' }}>Saved</span>
            )}
            <button
              type="submit"
              className="btn-primary"
              disabled={updating || !title.trim()}
              style={{ minHeight: 38, padding: '0 16px', fontSize: 13 }}
            >
              {updating ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>

        {/* Assignees */}
        <div style={{ borderTop: '1px solid #E7E5DF', paddingTop: 14, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>
              <Users size={14} /> Assignees
            </span>
            {unassignedMembers.length > 0 ? (
              <select
                aria-label="Add assignee"
                value=""
                onChange={(e) => void handleAddAssignee(e.target.value)}
                style={{
                  border: '1px solid #DDDBD3',
                  borderRadius: 8,
                  padding: '5px 10px',
                  fontSize: 12,
                  background: '#fff',
                }}
              >
                <option value="">+ Assign member…</option>
                {unassignedMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name} ({m.role})
                  </option>
                ))}
              </select>
            ) : (
              <span className="muted" style={{ fontSize: 12 }}>
                {members.length === 0 ? 'No project members available' : 'All project members assigned'}
              </span>
            )}
          </div>
          {task.assignees.length === 0 ? (
            <div className="muted">No assignees yet.</div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {task.assignees.map((assignee) => (
                <span
                  key={assignee.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: '#F6F5F2',
                    border: '1px solid #E7E5DF',
                    fontSize: 12,
                    fontWeight: 500,
                  }}
                >
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: getAvatarColor(assignee.id),
                      color: '#fff',
                      fontSize: 9,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {getInitials(assignee.name)}
                  </span>
                  {assignee.name}
                  <button
                    type="button"
                    aria-label={`Unassign ${assignee.name}`}
                    onClick={() => void unassignTask(projectId, boardId, task.id, assignee.id)}
                    style={{ border: 0, background: 'none', color: '#6A6E85', padding: 0, display: 'inline-flex' }}
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Labels */}
        <div style={{ borderTop: '1px solid #E7E5DF', paddingTop: 14, display: 'grid', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>
            <Tag size={14} /> Labels
          </span>
          {labels.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>
              No labels defined for this project yet. Create one below to attach it:
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {labels.map((label) => {
                const active = assignedLabelIds.has(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    onClick={() => void handleToggleLabel(label.id)}
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: `1px solid ${active ? label.color : '#DDDBD3'}`,
                      background: active ? `${label.color}24` : '#fff',
                      color: active ? label.color : '#4A4E63',
                    }}
                  >
                    {active ? '✓ ' : ''}
                    {label.name}
                  </button>
                );
              })}
            </div>
          )}
          <form onSubmit={handleQuickCreateLabel} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="color"
              aria-label="New label color"
              value={newLabelColor}
              onChange={(e) => setNewLabelColor(e.target.value)}
              style={{ width: 30, height: 30, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
            />
            <input
              value={newLabelName}
              onChange={(e) => setNewLabelName(e.target.value)}
              placeholder="Create & attach a label..."
              maxLength={50}
              style={{
                flex: 1,
                border: '1px solid #DDDBD3',
                borderRadius: 8,
                padding: '6px 10px',
                fontSize: 13,
              }}
            />
            <button
              type="submit"
              className="btn-ghost"
              disabled={creating || !newLabelName.trim()}
              style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
            >
              + Add
            </button>
          </form>
        </div>

        {/* Dependencies */}
        <div style={{ borderTop: '1px solid #E7E5DF', paddingTop: 14, display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>
              <Link2 size={14} /> Dependencies ({task.dependencies.length})
            </span>
            {availableDependencies.length > 0 ? (
              <div style={{ display: 'flex', gap: 6 }}>
                <select
                  aria-label="Select blocking task"
                  value={selectedDependencyId}
                  onChange={(e) => setSelectedDependencyId(e.target.value)}
                  style={{
                    border: '1px solid #DDDBD3',
                    borderRadius: 8,
                    padding: '5px 8px',
                    fontSize: 12,
                    maxWidth: 210,
                    background: '#fff',
                  }}
                >
                  <option value="">Blocked by task…</option>
                  {availableDependencies.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={!selectedDependencyId}
                  onClick={() => void handleAddDependency()}
                  style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                >
                  Link
                </button>
              </div>
            ) : (
              <span className="muted" style={{ fontSize: 12 }}>
                {allTasks.length <= 1
                  ? 'Create another task on this board to link a dependency'
                  : 'All other tasks on this board are already linked'}
              </span>
            )}
          </div>
          {task.dependencies.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              {task.dependencies.map((dep) => {
                const target = taskMap.get(dep.dependsOnTaskId);
                return (
                  <div
                    key={dep.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: '#F6F5F2',
                      fontSize: 12,
                    }}
                  >
                    <span>
                      Blocked by <strong>{target?.title ?? dep.dependsOnTaskId}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeDependency(projectId, boardId, task.id, dep.dependsOnTaskId)}
                      style={{ border: 0, background: 'none', color: '#B91C1C', fontSize: 12 }}
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Subtasks */}
        <div style={{ borderTop: '1px solid #E7E5DF', paddingTop: 14, display: 'grid', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>
            <GitBranch size={14} /> Subtasks ({task.subtasks.length})
          </span>
          {task.subtasks.length > 0 && (
            <div style={{ display: 'grid', gap: 4 }}>
              {task.subtasks.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectTask?.(sub.id)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid #E7E5DF',
                    background: '#fff',
                    fontSize: 13,
                    display: 'flex',
                    justifyContent: 'space-between',
                    width: '100%',
                    textAlign: 'left',
                    cursor: onSelectTask ? 'pointer' : 'default',
                  }}
                >
                  <span>{sub.title}</span>
                  <span className="muted" style={{ fontSize: 11 }}>{sub.priority}</span>
                </button>
              ))}
            </div>
          )}
          <form onSubmit={handleCreateSubtask} style={{ display: 'flex', gap: 8 }}>
            <input
              value={subtaskTitle}
              onChange={(e) => setSubtaskTitle(e.target.value)}
              placeholder="Add a subtask..."
              style={{
                flex: 1,
                border: '1px solid #DDDBD3',
                borderRadius: 8,
                padding: '7px 10px',
                fontSize: 13,
              }}
            />
            <button
              type="submit"
              className="btn-ghost"
              disabled={creating || !subtaskTitle.trim()}
              style={{ minHeight: 34, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <Plus size={14} /> Add
            </button>
          </form>
        </div>

        {/* Footer delete */}
        <div style={{ borderTop: '1px solid #E7E5DF', paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 12px',
                borderRadius: 8,
                border: '1px solid #FECACA',
                background: '#FEF2F2',
                color: '#B91C1C',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <Trash2 size={14} /> Delete task
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, color: '#B91C1C', fontWeight: 600 }}>Confirm delete?</span>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: 0,
                  background: '#DC2626',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {deleting ? 'Deleting…' : 'Yes, delete'}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setConfirmDelete(false)}
                style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
              >
                Cancel
              </button>
            </div>
          )}
          <button type="button" className="btn-ghost" onClick={onClose} style={{ minHeight: 38 }}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
