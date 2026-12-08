import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, CheckCircle2, Info, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { useProjectStore } from '../store/project.store';
import { useProjectSidebarStore } from '../store/project-sidebar.store';
import type { Project, ProjectPriority, ProjectStatus } from '../types/project.types';

const STATUS_OPTIONS: ProjectStatus[] = [
  'Planning',
  'Active',
  'On Hold',
  'Completed',
  'Cancelled',
];

const PRIORITY_OPTIONS: ProjectPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

function toDateInput(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10);
}

interface ProjectSettingsSectionProps {
  project: Project;
  organizationId: string;
  canManage: boolean;
  onUpdated: (updated: Project) => void;
  onDeleted: () => void;
}

/** Project Settings panel for updating metadata, archiving/restoring, or permanently deleting a project. */
export function ProjectSettingsSection({
  project,
  organizationId,
  canManage,
  onUpdated,
  onDeleted,
}: ProjectSettingsSectionProps) {
  const { updateProject, deleteProject, updating, deleting, error, clearError } =
    useProjectStore();
  const { syncProject, removeProject } = useProjectSidebarStore();

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');
  const [coverImageUrl, setCoverImageUrl] = useState(project.coverImageUrl ?? '');
  const [status, setStatus] = useState<ProjectStatus>(project.status);
  const [priority, setPriority] = useState<ProjectPriority>(project.priority);
  const [startDate, setStartDate] = useState(toDateInput(project.startDate));
  const [dueDate, setDueDate] = useState(toDateInput(project.dueDate));

  const [localError, setLocalError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmName, setConfirmName] = useState('');

  const resetFields = (source: Project) => {
    setName(source.name);
    setDescription(source.description ?? '');
    setCoverImageUrl(source.coverImageUrl ?? '');
    setStatus(source.status);
    setPriority(source.priority);
    setStartDate(toDateInput(source.startDate));
    setDueDate(toDateInput(source.dueDate));
    setLocalError(null);
  };

  useEffect(() => {
    resetFields(project);
    clearError();
  }, [project, clearError]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setLocalError(null);
    setSavedMessage(null);
    clearError();

    const trimmedName = name.trim();
    if (trimmedName.length < 3) {
      setLocalError('Project name must be at least 3 characters.');
      return;
    }
    if (startDate && dueDate && dueDate < startDate) {
      setLocalError('Due date cannot be earlier than start date.');
      return;
    }

    const updated = await updateProject(organizationId, project.id, {
      name: trimmedName,
      description: description.trim() ? description.trim() : null,
      coverImageUrl: coverImageUrl.trim() ? coverImageUrl.trim() : null,
      status,
      priority,
      startDate: startDate || null,
      dueDate: dueDate || null,
    });

    if (updated) {
      syncProject(updated);
      onUpdated(updated);
      setSavedMessage('Project settings saved.');
      window.setTimeout(() => setSavedMessage(null), 3000);
    }
  };

  const handleToggleArchive = async () => {
    if (!canManage) return;
    setLocalError(null);
    setSavedMessage(null);
    clearError();

    const nextArchived = !project.archivedAt;
    const updated = await updateProject(organizationId, project.id, {
      archived: nextArchived,
    });

    if (updated) {
      syncProject(updated);
      onUpdated(updated);
      setSavedMessage(nextArchived ? 'Project archived.' : 'Project restored.');
      window.setTimeout(() => setSavedMessage(null), 3000);
    }
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || confirmName.trim() !== project.name) return;
    const ok = await deleteProject(organizationId, project.id);
    if (ok) {
      removeProject(project.id);
      setShowDeleteModal(false);
      onDeleted();
    }
  };

  const displayError = localError ?? error;
  const isArchived = Boolean(project.archivedAt);

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, color: '#1B1D2A' }}>Project settings</h2>
        <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
          Manage project details, schedule, archive status, and deletion.
        </p>
      </div>

      {!canManage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
            borderRadius: 10,
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            color: '#475569',
            fontSize: 13,
          }}
        >
          <Info size={16} />
          <span>
            You have read-only access. Only organization Owners and Admins can modify or delete project settings.
          </span>
        </div>
      )}

      {displayError && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          {displayError}
        </div>
      )}

      {savedMessage && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            borderRadius: 10,
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
            color: '#047857',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={16} />
          <span>{savedMessage}</span>
        </div>
      )}

      {/* General Settings Form */}
      <form
        onSubmit={handleSave}
        style={{
          display: 'grid',
          gap: 16,
          padding: 20,
          borderRadius: 12,
          border: '1px solid #E7E5DF',
          background: '#FAF9F6',
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 700, color: '#1B1D2A' }}>General details</div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="settings-project-name">Project name</label>
          <input
            id="settings-project-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!canManage || updating}
            required
            minLength={3}
            maxLength={150}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="settings-project-description">Description</label>
          <textarea
            id="settings-project-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={!canManage || updating}
            maxLength={2000}
            rows={3}
            placeholder="Describe project goals and scope..."
            style={{ resize: 'vertical' }}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="settings-project-cover">Cover image URL (optional)</label>
          <input
            id="settings-project-cover"
            type="url"
            value={coverImageUrl}
            onChange={(e) => setCoverImageUrl(e.target.value)}
            disabled={!canManage || updating}
            maxLength={500}
            placeholder="https://example.com/cover.png"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="settings-project-status">Status</label>
            <select
              id="settings-project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              disabled={!canManage || updating}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="settings-project-priority">Priority</label>
            <select
              id="settings-project-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as ProjectPriority)}
              disabled={!canManage || updating}
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="settings-project-start">Start date</label>
            <input
              id="settings-project-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={!canManage || updating}
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="settings-project-due">Due date</label>
            <input
              id="settings-project-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={!canManage || updating}
            />
          </div>
        </div>

        {canManage && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              className="btn-ghost"
              disabled={updating}
              onClick={() => resetFields(project)}
              style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}
            >
              Reset
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={updating || name.trim().length < 3}
              style={{
                minHeight: 38,
                padding: '0 16px',
                fontSize: 13,
                opacity: updating || name.trim().length < 3 ? 0.65 : 1,
              }}
            >
              {updating ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        )}
      </form>

      {/* Archive / Restore */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          padding: 20,
          borderRadius: 12,
          border: '1px solid #E7E5DF',
          background: '#fff',
        }}
      >
        <div style={{ display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#1B1D2A' }}>
            {isArchived ? 'Restore project' : 'Archive project'}
          </div>
          <div className="muted" style={{ fontSize: 13 }}>
            {isArchived
              ? 'This project is currently archived. Restore it to mark it active again.'
              : 'Mark this project as archived without deleting its boards or tasks.'}
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn-ghost"
            disabled={updating}
            onClick={() => void handleToggleArchive()}
            style={{
              minHeight: 38,
              padding: '0 14px',
              fontSize: 13,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {isArchived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
            {isArchived ? 'Restore project' : 'Archive project'}
          </button>
        )}
      </div>

      {/* Danger Zone */}
      {canManage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            padding: 20,
            borderRadius: 12,
            border: '1px solid #FECACA',
            background: '#FEF2F2',
          }}
        >
          <div style={{ display: 'grid', gap: 4 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#991B1B' }}>Danger zone</div>
            <div style={{ fontSize: 13, color: '#B91C1C' }}>
              Permanently delete this project along with all its boards, columns, tasks, and labels.
            </div>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              setConfirmName('');
              setShowDeleteModal(true);
            }}
            style={{
              minHeight: 38,
              padding: '0 14px',
              borderRadius: 10,
              border: 0,
              background: '#DC2626',
              color: '#fff',
              fontSize: 13,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              opacity: deleting ? 0.65 : 1,
            }}
          >
            <Trash2 size={14} /> Delete project
          </button>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={showDeleteModal}
        title="Delete project"
        onClose={() => setShowDeleteModal(false)}
      >
        <form onSubmit={handleDelete} style={{ display: 'grid', gap: 14 }}>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#4A4E63' }}>
            This action cannot be undone. Type <strong>{project.name}</strong> to permanently delete this project and all of its boards and tasks.
          </p>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="confirm-delete-project">Confirm project name</label>
            <input
              id="confirm-delete-project"
              autoFocus
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={project.name}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn-ghost"
              disabled={deleting}
              onClick={() => setShowDeleteModal(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting || confirmName.trim() !== project.name}
              style={{
                minHeight: 44,
                padding: '0 18px',
                borderRadius: 10,
                border: 0,
                background: '#DC2626',
                color: '#fff',
                fontWeight: 600,
                fontSize: 14,
                opacity: deleting || confirmName.trim() !== project.name ? 0.55 : 1,
                cursor:
                  deleting || confirmName.trim() !== project.name
                    ? 'not-allowed'
                    : 'pointer',
              }}
            >
              {deleting ? 'Deleting…' : 'Permanently delete'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
