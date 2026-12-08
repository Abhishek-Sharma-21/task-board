import { useEffect, useState } from 'react';
import type { CreateProjectInput, Project, ProjectPriority, ProjectStatus } from '../types/project.types';

interface ProjectFormProps {
  initial?: Project | null;
  submitting?: boolean;
  submitLabel: string;
  onSubmit: (input: CreateProjectInput) => Promise<void> | void;
  onCancel: () => void;
}

const statusOptions: ProjectStatus[] = ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'];
const priorityOptions: ProjectPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

function toDateInput(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10);
}

export function ProjectForm({ initial, submitting = false, submitLabel, onSubmit, onCancel }: ProjectFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [coverImageUrl, setCoverImageUrl] = useState(initial?.coverImageUrl ?? '');
  const [status, setStatus] = useState<ProjectStatus>(initial?.status ?? 'Planning');
  const [priority, setPriority] = useState<ProjectPriority>(initial?.priority ?? 'Medium');
  const [startDate, setStartDate] = useState(toDateInput(initial?.startDate));
  const [dueDate, setDueDate] = useState(toDateInput(initial?.dueDate));
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setName(initial?.name ?? '');
    setDescription(initial?.description ?? '');
    setCoverImageUrl(initial?.coverImageUrl ?? '');
    setStatus(initial?.status ?? 'Planning');
    setPriority(initial?.priority ?? 'Medium');
    setStartDate(toDateInput(initial?.startDate));
    setDueDate(toDateInput(initial?.dueDate));
    setLocalError(null);
  }, [initial]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const trimmedName = name.trim();
    if (trimmedName.length < 3) {
      setLocalError('Project name must be at least 3 characters.');
      return;
    }
    if (startDate && dueDate && dueDate < startDate) {
      setLocalError('Due date cannot be earlier than start date.');
      return;
    }

    await onSubmit({
      name: trimmedName,
      description: description.trim() || undefined,
      coverImageUrl: coverImageUrl.trim() || undefined,
      status,
      priority,
      startDate: startDate || undefined,
      dueDate: dueDate || undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={3}
          maxLength={150}
          placeholder="Project name"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
        />
      </label>

      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Description</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="Description (optional)"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, resize: 'vertical' }}
        />
      </label>

      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Cover image URL</span>
        <input
          value={coverImageUrl}
          onChange={(e) => setCoverImageUrl(e.target.value)}
          maxLength={500}
          placeholder="https://... (optional)"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
        />
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Status</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as ProjectStatus)}
            style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, background: '#fff' }}
          >
            {statusOptions.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </label>

        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Priority</span>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as ProjectPriority)}
            style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, background: '#fff' }}
          >
            {priorityOptions.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Start date</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
          />
        </label>

        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Due date</span>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
          />
        </label>
      </div>

      {localError && <div style={{ color: '#B91C1C', fontSize: 13 }}>{localError}</div>}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={submitting} style={{ minHeight: 38, padding: '0 14px', opacity: submitting ? 0.7 : 1 }}>
          Cancel
        </button>
        <button className="btn-primary" type="submit" disabled={submitting} style={{ minHeight: 38, padding: '0 14px', opacity: submitting ? 0.7 : 1 }}>
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
