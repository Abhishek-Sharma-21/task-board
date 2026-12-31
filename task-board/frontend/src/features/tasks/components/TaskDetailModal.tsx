import { useEffect, useState } from 'react';
import { CheckCircle2, GitBranch, Link2, Plus, Tag, Trash2, Users, X } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { MentionTextarea } from '../../../components/ui/MentionTextarea';
import { Select } from '../../../components/ui/Select';
import { useAuthStore } from '../../auth/store/auth.store';
import type { BoardColumn } from '../../boards/types/board.types';
import type { ProjectMember } from '../../projects/types/project.types';
import { useTaskStore } from '../store/tasks.store';
import type { Task, TaskLabel, TaskPriority } from '../types/task.types';
import {
  COLOR_SWATCHES,
  calculateDurationDays,
  daysToEstimateMinutes,
  estimateMinutesToDays,
  formatShortDate,
  getAvatarColor,
  getInitials,
  toDateInputValue,
} from './task-ui.utils';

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
  canEdit?: boolean;
  canDelete?: boolean;
}

interface PendingNewLabel {
  id: string;
  name: string;
  color: string;
}

interface PendingSubtask {
  tempId: string;
  title: string;
}

/** Rich task inspector modal that stages field, assignee, label, dependency, and subtask edits until Save changes is clicked. */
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
  canEdit = true,
  canDelete = true,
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

  const currentUserId = useAuthStore((s) => s.user?.id);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [boardColumnId, setBoardColumnId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [estimateDays, setEstimateDays] = useState('');
  const [manualEstimate, setManualEstimate] = useState(false);
  const [draftAssigneeIds, setDraftAssigneeIds] = useState<string[]>([]);
  const [draftLabelIds, setDraftLabelIds] = useState<string[]>([]);
  const [pendingNewLabels, setPendingNewLabels] = useState<PendingNewLabel[]>([]);
  const [draftDependencyIds, setDraftDependencyIds] = useState<string[]>([]);
  const [pendingSubtasks, setPendingSubtasks] = useState<PendingSubtask[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedDependencyId, setSelectedDependencyId] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState(COLOR_SWATCHES[0]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const taskId = task?.id ?? null;

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setBoardColumnId(task.boardColumnId);
    setPriority(task.priority);
    setStartDate(toDateInputValue(task.startDate));
    setDueDate(toDateInputValue(task.dueDate));
    setEstimateDays(estimateMinutesToDays(task.estimateMinutes));
    setManualEstimate(false);
    setDraftAssigneeIds(task.assignees.map((a) => a.id));
    setDraftLabelIds(task.labels.map((l) => l.id));
    setPendingNewLabels([]);
    setDraftDependencyIds(task.dependencies.map((d) => d.dependsOnTaskId));
    setPendingSubtasks([]);
    setConfirmDelete(false);
    setSelectedDependencyId('');
    setSubtaskTitle('');
    setNewLabelName('');
    setNewLabelColor(COLOR_SWATCHES[0]);
    setSaving(false);
    setSavedNotice(false);
    // Reset local draft only when switching to a different task (or opening from closed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  if (!task) return null;

  const assignedIds = new Set(draftAssigneeIds);
  const memberByUserId = new Map(members.map((m) => [m.userId, m.user]));
  const existingAssigneeById = new Map(task.assignees.map((a) => [a.id, a]));
  const draftAssignees = draftAssigneeIds
    .map((id) => existingAssigneeById.get(id) ?? memberByUserId.get(id) ?? null)
    .filter((u): u is { id: string; name: string; email: string } => Boolean(u));
  const unassignedMembers = members.filter((m) => !assignedIds.has(m.userId));

  const assignedLabelIds = new Set(draftLabelIds);
  const displayedLabels: TaskLabel[] = [
    ...labels,
    ...pendingNewLabels.map((nl) => ({
      id: nl.id,
      name: nl.name,
      color: nl.color,
    })),
  ];

  const existingDependencyIds = new Set(draftDependencyIds);
  const availableDependencies = allTasks.filter(
    (t) => t.id !== task.id && !existingDependencyIds.has(t.id),
  );
  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const parentTask = task.parentTaskId ? taskMap.get(task.parentTaskId) : null;

  const origStart = toDateInputValue(task.startDate);
  const origDue = toDateInputValue(task.dueDate);
  const origEstimateDays = estimateMinutesToDays(task.estimateMinutes);
  const estimateChanged = estimateDays.trim() !== origEstimateDays;
  const invalidDateRange = Boolean(startDate && dueDate && dueDate < startDate);
  const coreFieldsChanged =
    title.trim() !== task.title ||
    (description.trim() || null) !== (task.description ?? null) ||
    priority !== task.priority ||
    startDate !== origStart ||
    dueDate !== origDue ||
    estimateChanged;
  const columnChanged = Boolean(boardColumnId && boardColumnId !== task.boardColumnId);

  const applyDateChange = (nextStart: string, nextDue: string) => {
    setStartDate(nextStart);
    setDueDate(nextDue);
    if (!manualEstimate) {
      const calculatedDays = calculateDurationDays(nextStart, nextDue);
      setEstimateDays(calculatedDays != null ? String(calculatedDays) : '');
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving || invalidDateRange) return;

    setSaving(true);
    setSavedNotice(false);
    try {
      const targetBoardColumnId = boardColumnId || task.boardColumnId;
      if (columnChanged) {
        const moved = await moveTask(projectId, boardId, task.id, {
          boardColumnId: targetBoardColumnId,
        });
        if (!moved) return;
      }

      if (coreFieldsChanged) {
        const nextEstimateMinutes = estimateChanged
          ? daysToEstimateMinutes(estimateDays)
          : (task.estimateMinutes ?? null);
        const updated = await updateTask(projectId, boardId, task.id, {
          title: title.trim(),
          description: description.trim() || null,
          priority,
          startDate: startDate || null,
          dueDate: dueDate || null,
          estimateMinutes: nextEstimateMinutes,
        });
        if (!updated) return;
      }

      const origAssigneeIds = new Set(task.assignees.map((a) => a.id));
      const nextAssigneeIds = new Set(draftAssigneeIds);
      const addedAssigneeIds = draftAssigneeIds.filter((id) => !origAssigneeIds.has(id));
      const removedAssigneeIds = task.assignees
        .map((a) => a.id)
        .filter((id) => !nextAssigneeIds.has(id));

      if (addedAssigneeIds.length > 0) {
        const res = await assignTask(projectId, boardId, task.id, {
          assignees: addedAssigneeIds.map((userId) => ({ userId })),
        });
        if (!res) return;
      }
      for (const userId of removedAssigneeIds) {
        const res = await unassignTask(projectId, boardId, task.id, userId);
        if (!res) return;
      }

      // Create any newly staged labels that are still selected, mapping tempId -> realId
      const tempToRealLabelId = new Map<string, string>();
      const pendingById = new Map(pendingNewLabels.map((nl) => [nl.id, nl]));
      for (const id of draftLabelIds) {
        const pending = pendingById.get(id);
        if (!pending) continue;
        const created = await createLabel(projectId, boardId, {
          name: pending.name,
          color: pending.color,
        });
        if (!created) return;
        tempToRealLabelId.set(pending.id, created.id);
      }

      const resolvedDraftLabelIds = draftLabelIds.map(
        (id) => tempToRealLabelId.get(id) ?? id,
      );
      const origLabelIds = new Set(task.labels.map((l) => l.id));
      const nextLabelIds = new Set(resolvedDraftLabelIds);
      const addedLabelIds = resolvedDraftLabelIds.filter((id) => !origLabelIds.has(id));
      const removedLabelIds = task.labels
        .map((l) => l.id)
        .filter((id) => !nextLabelIds.has(id));

      if (addedLabelIds.length > 0) {
        const res = await assignLabels(projectId, boardId, task.id, { labelIds: addedLabelIds });
        if (!res) return;
      }
      for (const labelId of removedLabelIds) {
        const res = await unassignLabel(projectId, boardId, task.id, labelId);
        if (!res) return;
      }

      const origDepIds = new Set(task.dependencies.map((d) => d.dependsOnTaskId));
      const nextDepIds = new Set(draftDependencyIds);
      const addedDepIds = draftDependencyIds.filter((id) => !origDepIds.has(id));
      const removedDepIds = task.dependencies
        .map((d) => d.dependsOnTaskId)
        .filter((id) => !nextDepIds.has(id));

      for (const dependsOnTaskId of addedDepIds) {
        const res = await addDependency(projectId, boardId, task.id, { dependsOnTaskId });
        if (!res) return;
      }
      for (const dependsOnTaskId of removedDepIds) {
        const res = await removeDependency(projectId, boardId, task.id, dependsOnTaskId);
        if (!res) return;
      }

      for (const sub of pendingSubtasks) {
        const created = await createTask(projectId, boardId, {
          title: sub.title,
          boardColumnId: targetBoardColumnId,
          parentTaskId: task.id,
          priority: 'Medium',
        });
        if (!created) return;
      }

      setDraftLabelIds(resolvedDraftLabelIds);
      setPendingNewLabels([]);
      setPendingSubtasks([]);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLabel = (labelId: string) => {
    setDraftLabelIds((prev) =>
      prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId],
    );
  };

  const handleQuickCreateLabel = () => {
    const trimmed = newLabelName.trim();
    if (!trimmed) return;
    const tempId = `pending-label-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setPendingNewLabels((prev) => [...prev, { id: tempId, name: trimmed, color: newLabelColor }]);
    setDraftLabelIds((prev) => [...prev, tempId]);
    setNewLabelName('');
  };

  const handleAddAssignee = (userId: string) => {
    if (!userId) return;
    setDraftAssigneeIds((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
  };

  const handleRemoveAssignee = (userId: string) => {
    setDraftAssigneeIds((prev) => prev.filter((id) => id !== userId));
  };

  const handleAddDependency = () => {
    if (!selectedDependencyId) return;
    setDraftDependencyIds((prev) =>
      prev.includes(selectedDependencyId) ? prev : [...prev, selectedDependencyId],
    );
    setSelectedDependencyId('');
  };

  const handleRemoveDependency = (dependsOnTaskId: string) => {
    setDraftDependencyIds((prev) => prev.filter((id) => id !== dependsOnTaskId));
  };

  const handleCreateSubtask = () => {
    const trimmed = subtaskTitle.trim();
    if (!trimmed) return;
    const tempId = `pending-sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setPendingSubtasks((prev) => [...prev, { tempId, title: trimmed }]);
    setSubtaskTitle('');
  };

  const handleRemovePendingSubtask = (tempId: string) => {
    setPendingSubtasks((prev) => prev.filter((sub) => sub.tempId !== tempId));
  };

  const handleDelete = async () => {
    const ok = await deleteTask(projectId, boardId, task.id);
    if (ok) onClose();
  };

  return (
    <Modal open={Boolean(task)} title="Task details" onClose={onClose} maxWidth={660}>
      <form onSubmit={handleSaveDetails} style={{ display: 'grid', gap: 20 }}>
        <fieldset
          disabled={!canEdit}
          style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gap: 20 }}
        >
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

        {/* Core fields */}
        <div style={{ display: 'grid', gap: 12 }}>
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
            <MentionTextarea
              id="detail-desc"
              value={description}
              onChange={setDescription}
              members={members
                .filter((m) => m.user)
                .map((m) => ({
                  id: m.user!.id,
                  name: m.user!.name,
                  email: m.user!.email,
                }))}
              currentUserId={currentUserId}
              rows={3}
              maxLength={2000}
              placeholder="Add description… Type @ to mention a teammate"
              style={{ resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="detail-col">Column</label>
              <Select
                id="detail-col"
                aria-label="Column"
                value={boardColumnId}
                onChange={setBoardColumnId}
                fullWidth
                options={columns.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="detail-priority">Priority</label>
              <Select
                id="detail-priority"
                aria-label="Priority"
                value={priority}
                onChange={(val) => setPriority(val as TaskPriority)}
                fullWidth
                options={[
                  { value: 'Low', label: 'Low' },
                  { value: 'Medium', label: 'Medium' },
                  { value: 'High', label: 'High' },
                  { value: 'Urgent', label: 'Urgent' },
                ]}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="detail-start">Start date</label>
                <input
                  id="detail-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => applyDateChange(e.target.value, dueDate)}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="detail-due">Due date</label>
                <input
                  id="detail-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => applyDateChange(startDate, e.target.value)}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="detail-est">Estimate (days)</label>
                <input
                  id="detail-est"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="Auto or days"
                  value={estimateDays}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setEstimateDays(nextVal);
                    setManualEstimate(nextVal.trim().length > 0);
                  }}
                />
              </div>
            </div>
            {invalidDateRange ? (
              <p className="field-error" style={{ marginTop: 6 }}>
                Due date must be on or after the start date.
              </p>
            ) : (
              <p style={{ marginTop: 6, marginBottom: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
                {startDate && dueDate
                  ? 'Calculated automatically from Start & Due dates (you can override in days).'
                  : 'No due date set — enter Estimate (days) manually or leave blank.'}
              </p>
            )}
          </div>
        </div>

        {/* Assignees */}
        <div style={{ borderTop: '1px solid #E6E2F5', paddingTop: 14, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E6C' }}>
              <Users size={14} /> Assignees
            </span>
            {unassignedMembers.length > 0 ? (
              <Select
                aria-label="Add assignee"
                value=""
                onChange={(val) => { if (val) handleAddAssignee(val); }}
                placeholder="+ Assign member…"
                size="sm"
                menuMinWidth={210}
                options={unassignedMembers.map((m) => ({
                  value: m.userId,
                  label: `${m.user.name} (${m.role})`,
                }))}
              />
            ) : (
              <span className="muted" style={{ fontSize: 12 }}>
                {members.length === 0 ? 'No project members available' : 'All project members assigned'}
              </span>
            )}
          </div>
          {draftAssignees.length === 0 ? (
            <div className="muted">No assignees yet.</div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {draftAssignees.map((assignee) => (
                <span
                  key={assignee.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: '#F6F5FC',
                    border: '1px solid #E6E2F5',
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
                    onClick={() => handleRemoveAssignee(assignee.id)}
                    style={{ border: 0, background: 'none', color: '#6C7090', padding: 0, display: 'inline-flex' }}
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Labels */}
        <div style={{ borderTop: '1px solid #E6E2F5', paddingTop: 14, display: 'grid', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E6C' }}>
            <Tag size={14} /> Labels
          </span>
          {displayedLabels.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>
              No labels defined for this project yet. Create one below to attach it:
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {displayedLabels.map((label) => {
                const active = assignedLabelIds.has(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    onClick={() => handleToggleLabel(label.id)}
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: `1px solid ${active ? label.color : '#DCD7EE'}`,
                      background: active ? `${label.color}24` : '#fff',
                      color: active ? label.color : '#4A4E6C',
                    }}
                  >
                    {active ? '✓ ' : ''}
                    {label.name}
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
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
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickCreateLabel();
                }
              }}
              placeholder="Create & attach a label..."
              maxLength={50}
              style={{
                flex: 1,
                border: '1px solid #DCD7EE',
                borderRadius: 8,
                padding: '6px 10px',
                fontSize: 13,
              }}
            />
            <button
              type="button"
              className="btn-ghost"
              disabled={saving || !newLabelName.trim()}
              onClick={handleQuickCreateLabel}
              style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
            >
              + Add
            </button>
          </div>
        </div>

        {/* Dependencies */}
        <div style={{ borderTop: '1px solid #E6E2F5', paddingTop: 14, display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E6C' }}>
              <Link2 size={14} /> Dependencies ({draftDependencyIds.length})
            </span>
            {availableDependencies.length > 0 ? (
              <div style={{ display: 'flex', gap: 6 }}>
                <Select
                  aria-label="Select blocking task"
                  value={selectedDependencyId}
                  onChange={setSelectedDependencyId}
                  placeholder="Blocked by task…"
                  size="sm"
                  style={{ maxWidth: 210 }}
                  menuMinWidth={220}
                  options={availableDependencies.map((t) => ({
                    value: t.id,
                    label: t.title,
                  }))}
                />
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={!selectedDependencyId}
                  onClick={handleAddDependency}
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
          {draftDependencyIds.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              {draftDependencyIds.map((dependsOnTaskId) => {
                const target = taskMap.get(dependsOnTaskId);
                return (
                  <div
                    key={dependsOnTaskId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: '#F6F5FC',
                      fontSize: 12,
                    }}
                  >
                    <span>
                      Blocked by <strong>{target?.title ?? dependsOnTaskId}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveDependency(dependsOnTaskId)}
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
        <div style={{ borderTop: '1px solid #E6E2F5', paddingTop: 14, display: 'grid', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#4A4E6C' }}>
            <GitBranch size={14} /> Subtasks ({task.subtasks.length + pendingSubtasks.length})
          </span>
          {(task.subtasks.length > 0 || pendingSubtasks.length > 0) && (
            <div style={{ display: 'grid', gap: 4 }}>
              {task.subtasks.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectTask?.(sub.id)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid #E6E2F5',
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
              {pendingSubtasks.map((sub) => (
                <div
                  key={sub.tempId}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px dashed #C7D2FE',
                    background: '#F7F6FE',
                    fontSize: 13,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span>{sub.title}</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span className="muted" style={{ fontSize: 11 }}>Pending</span>
                    <button
                      type="button"
                      aria-label={`Remove pending subtask ${sub.title}`}
                      onClick={() => handleRemovePendingSubtask(sub.tempId)}
                      style={{ border: 0, background: 'none', color: '#6C7090', padding: 0, display: 'inline-flex' }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={subtaskTitle}
              onChange={(e) => setSubtaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCreateSubtask();
                }
              }}
              placeholder="Add a subtask..."
              style={{
                flex: 1,
                border: '1px solid #DCD7EE',
                borderRadius: 8,
                padding: '7px 10px',
                fontSize: 13,
              }}
            />
            <button
              type="button"
              className="btn-ghost"
              disabled={creating || saving || !subtaskTitle.trim()}
              onClick={handleCreateSubtask}
              style={{ minHeight: 34, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <Plus size={14} /> Add
            </button>
          </div>
        </div>

        </fieldset>

        {/* Footer actions */}
        <div style={{ borderTop: '1px solid #E6E2F5', paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {canDelete && (!confirmDelete ? (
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
          ))}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 'auto' }}>
            {savedNotice && (
              <span style={{ fontSize: 12, fontWeight: 600, color: '#047857' }}>Saved</span>
            )}
            <button type="button" className="btn-ghost" onClick={onClose} disabled={saving} style={{ minHeight: 38 }}>
              Close
            </button>
            {canEdit && (
              <button
                type="submit"
                className="btn-primary"
                disabled={saving || updating || !title.trim() || invalidDateRange}
                style={{ minHeight: 38, padding: '0 16px', fontSize: 13 }}
              >
                {saving || updating ? 'Saving…' : 'Save changes'}
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
