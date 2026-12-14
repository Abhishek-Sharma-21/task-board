import { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import type { BoardColumn } from '../../boards/types/board.types';
import type { ProjectMember } from '../../projects/types/project.types';
import type { CreateTaskInput, TaskLabel, TaskPriority } from '../types/task.types';
import { calculateDurationDays, daysToEstimateMinutes } from './task-ui.utils';

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  columns: BoardColumn[];
  defaultColumnId?: string | null;
  defaultAssigneeIds?: string[];
  labels: TaskLabel[];
  members: ProjectMember[];
  creating: boolean;
  onSubmit: (input: CreateTaskInput) => Promise<void>;
}

/** Modal form for creating a task with column, priority, dates, estimate, assignees, and labels. */
export function TaskFormModal({
  open,
  onClose,
  columns,
  defaultColumnId,
  defaultAssigneeIds,
  labels,
  members,
  creating,
  onSubmit,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [boardColumnId, setBoardColumnId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [estimateDays, setEstimateDays] = useState('');
  const [manualEstimate, setManualEstimate] = useState(false);
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setDescription('');
    setBoardColumnId(defaultColumnId || columns[0]?.id || '');
    setPriority('Medium');
    setStartDate('');
    setDueDate('');
    setEstimateDays('');
    setManualEstimate(false);
    setSelectedAssignees(defaultAssigneeIds ?? []);
    setSelectedLabels([]);
  }, [open, defaultColumnId, defaultAssigneeIds, columns]);

  const applyDateChange = (nextStart: string, nextDue: string) => {
    setStartDate(nextStart);
    setDueDate(nextDue);
    const autoDays = calculateDurationDays(nextStart, nextDue);
    if (autoDays !== null) {
      setEstimateDays(String(autoDays));
      setManualEstimate(false);
    } else if (!manualEstimate) {
      setEstimateDays('');
    }
  };

  const invalidDateRange = Boolean(startDate && dueDate && dueDate < startDate);
  const autoDurationDays = calculateDurationDays(startDate, dueDate);

  const toggleItem = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !boardColumnId || invalidDateRange) return;
    const computedMinutes = daysToEstimateMinutes(estimateDays);
    await onSubmit({
      title: title.trim(),
      description: description.trim() || undefined,
      boardColumnId,
      priority,
      startDate: startDate || undefined,
      dueDate: dueDate || undefined,
      estimateMinutes: computedMinutes !== null ? computedMinutes : undefined,
      assigneeIds: selectedAssignees.length > 0 ? selectedAssignees : undefined,
      labelIds: selectedLabels.length > 0 ? selectedLabels : undefined,
    });
  };

  return (
    <Modal open={open} title="Create new task" onClose={onClose} maxWidth={560}>
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="task-title">Title</label>
          <input
            id="task-title"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to get done?"
            required
            minLength={1}
            maxLength={200}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="task-description">Description</label>
          <textarea
            id="task-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Add context, acceptance criteria, or notes..."
            style={{ resize: 'vertical' }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="task-column">Column</label>
            <select
              id="task-column"
              value={boardColumnId}
              onChange={(e) => setBoardColumnId(e.target.value)}
              required
            >
              {columns.length === 0 && <option value="">No columns</option>}
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="task-priority">Priority</label>
            <select
              id="task-priority"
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

        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="task-start">Start date</label>
              <input
                id="task-start"
                type="date"
                value={startDate}
                onChange={(e) => applyDateChange(e.target.value, dueDate)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="task-due">Due date</label>
              <input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => applyDateChange(startDate, e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="task-estimate">Estimate (days)</label>
              <input
                id="task-estimate"
                type="number"
                min={0}
                step="any"
                placeholder="Auto or days"
                value={estimateDays}
                onChange={(e) => {
                  const val = e.target.value;
                  setEstimateDays(val);
                  setManualEstimate(val.trim().length > 0);
                }}
              />
            </div>
          </div>
          {invalidDateRange ? (
            <div style={{ fontSize: 12, color: '#B91C1C' }}>
              Due date cannot be earlier than start date.
            </div>
          ) : startDate && !dueDate ? (
            <div className="muted" style={{ fontSize: 12 }}>
              No due date — enter Estimate (days) manually or add a due date to auto-calculate.
            </div>
          ) : !startDate && dueDate ? (
            <div className="muted" style={{ fontSize: 12 }}>
              Add a start date to auto-calculate days, or enter Estimate (days) manually.
            </div>
          ) : autoDurationDays !== null && !manualEstimate ? (
            <div className="muted" style={{ fontSize: 12 }}>
              Auto-calculated from start and due dates ({autoDurationDays} day{autoDurationDays === 1 ? '' : 's'}).
            </div>
          ) : null}
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>Labels</span>
          {labels.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>
              No labels yet. Use the <strong>Labels</strong> button in the board toolbar to create labels.
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {labels.map((label) => {
                const selected = selectedLabels.includes(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    onClick={() => toggleItem(selectedLabels, label.id, setSelectedLabels)}
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: `1px solid ${selected ? label.color : '#DDDBD3'}`,
                      background: selected ? `${label.color}24` : '#fff',
                      color: selected ? label.color : '#4A4E63',
                    }}
                  >
                    {selected ? '✓ ' : ''}
                    {label.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4E63' }}>Assignees</span>
          {members.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>
              No project members available yet. Add members to this project in the Members tab.
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {members.map((member) => {
                const selected = selectedAssignees.includes(member.userId);
                return (
                  <button
                    key={member.userId}
                    type="button"
                    onClick={() => toggleItem(selectedAssignees, member.userId, setSelectedAssignees)}
                    className={`chip ${selected ? 'on' : ''}`}
                    style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
                  >
                    {selected ? '✓ ' : ''}
                    {member.user.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={creating}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={creating || !title.trim() || !boardColumnId || invalidDateRange}
            style={{ opacity: creating || !title.trim() || !boardColumnId || invalidDateRange ? 0.65 : 1 }}
          >
            {creating ? 'Creating…' : 'Create Task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
