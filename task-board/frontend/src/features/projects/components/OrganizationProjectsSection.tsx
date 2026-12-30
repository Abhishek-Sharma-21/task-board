import { useEffect, useMemo, useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { CardGridSkeleton } from '../../../components/ui/Skeleton';
import { ProjectCard } from '../components/ProjectCard';
import { ProjectForm } from '../components/ProjectForm';
import { useProjectStore } from '../store/project.store';
import type { CreateProjectInput, Project, ProjectPriority, ProjectStatus } from '../types/project.types';
import type { WorkspaceType } from '../../organizations/types/organization.types';

const PROJECTS_PAGE_SIZE = 8;

interface OrganizationProjectsSectionProps {
  organizationId: string;
  canManage: boolean;
  workspaceType?: WorkspaceType;
}

const statusOptions: Array<ProjectStatus | 'All'> = ['All', 'Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'];
const priorityOptions: Array<ProjectPriority | 'All'> = ['All', 'Low', 'Medium', 'High', 'Urgent'];

export function OrganizationProjectsSection({ organizationId, canManage, workspaceType }: OrganizationProjectsSectionProps) {
  const navigate = useNavigate();
  const {
    projects,
    pagination,
    loading,
    creating,
    updating,
    deleting,
    error,
    query,
    fetchProjects,
    createProject,
    updateProject,
    deleteProject,
    setQuery,
    clearError,
  } = useProjectStore();

  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);

  useEffect(() => {
    setSearch('');
    setQuery({ page: 1, limit: PROJECTS_PAGE_SIZE, search: undefined, status: undefined, priority: undefined });
    void fetchProjects(organizationId, { page: 1, limit: PROJECTS_PAGE_SIZE, search: undefined, status: undefined, priority: undefined }, false, workspaceType);
  }, [organizationId, fetchProjects, setQuery, workspaceType]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const trimmed = search.trim();
      if ((query.search ?? '') === trimmed) return;
      void fetchProjects(organizationId, { page: 1, search: trimmed || undefined }, false, workspaceType);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [search, organizationId, fetchProjects, query.search, workspaceType]);

  const totalLabel = useMemo(() => {
    if (!pagination) return `${projects.length} projects`;
    return `${pagination.total} project${pagination.total === 1 ? '' : 's'}`;
  }, [pagination, projects.length]);

  async function handleCreate(input: CreateProjectInput) {
    clearError();
    const created = await createProject(organizationId, input);
    if (created) {
      setShowCreate(false);
      // Navigate based on workspace type
      if (workspaceType === 'PERSONAL') {
        navigate(`/personal/projects/${created.id}/board`);
      } else {
        navigate(`/organizations/${organizationId}/projects/${created.id}/board`);
      }
    }
  }

  async function handleUpdate(input: CreateProjectInput) {
    if (!editing) return;
    clearError();
    const updated = await updateProject(organizationId, editing.id, input);
    if (updated) setEditing(null);
  }

  async function handleDelete() {
    if (!pendingDelete) return;
    clearError();
    const ok = await deleteProject(organizationId, pendingDelete.id);
    if (ok) {
      setPendingDelete(null);
      const nextPage =
        projects.length === 1 && (query.page ?? 1) > 1 ? (query.page ?? 1) - 1 : (query.page ?? 1);
      void fetchProjects(organizationId, { page: nextPage }, false, workspaceType);
    }
  }

  function onStatusChange(value: ProjectStatus | 'All') {
    void fetchProjects(organizationId, { page: 1, status: value === 'All' ? undefined : value }, false, workspaceType);
  }

  function onPriorityChange(value: ProjectPriority | 'All') {
    void fetchProjects(organizationId, { page: 1, priority: value === 'All' ? undefined : value }, false, workspaceType);
  }

  function onPageChange(page: number) {
    void fetchProjects(organizationId, { page }, false, workspaceType);
  }

  return (
    <section className="workspace-projects-section tb-projects-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <span className="tb-icon-chip" aria-hidden="true">
            <FolderKanban size={17} />
          </span>
          <div>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: '#181A2C' }}>Projects</h2>
            <div style={{ fontSize: 12.5, color: '#6C7090', marginTop: 2 }}>{totalLabel} · 8 per page</div>
          </div>
        </div>
        {canManage && (
          <button
            className="btn-primary"
            onClick={() => { clearError(); setShowCreate(true); }}
            style={{ minHeight: 38, padding: '0 16px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={16} />
            New project
          </button>
        )}
      </div>

      <div className="workspace-project-filters">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search projects..."
          aria-label="Search projects"
          className="tb-control"
        />
        <Select
          value={query.status ?? 'All'}
          onChange={(val) => onStatusChange(val as ProjectStatus | 'All')}
          aria-label="Filter by status"
          fullWidth
          options={statusOptions.map((opt) => ({
            value: opt,
            label: opt === 'All' ? 'All statuses' : opt,
          }))}
        />
        <Select
          value={query.priority ?? 'All'}
          onChange={(val) => onPriorityChange(val as ProjectPriority | 'All')}
          aria-label="Filter by priority"
          fullWidth
          options={priorityOptions.map((opt) => ({
            value: opt,
            label: opt === 'All' ? 'All priorities' : opt,
          }))}
        />
      </div>

      {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}

      {loading ? (
        <CardGridSkeleton count={8} label="Loading projects" />
      ) : projects.length === 0 ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: '28px 16px',
            color: '#6C7090',
            fontSize: 14,
            border: '1.5px dashed #DCD7EE',
            borderRadius: 16,
            background: '#FCFBFF',
            textAlign: 'center',
          }}
        >
          <span>No projects found.</span>
          {canManage && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => { clearError(); setShowCreate(true); }}
              style={{ minHeight: 36, padding: '0 14px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={15} /> Create your first project
            </button>
          )}
        </div>
      ) : (
        <div className="workspace-project-grid tb-projects-grid">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              canManage={canManage}
              onEdit={(p) => { clearError(); setEditing(p); }}
              onDelete={(p) => { clearError(); setPendingDelete(p); }}
            />
          ))}
          {canManage && projects.length < PROJECTS_PAGE_SIZE && (
            <button
              type="button"
              className="tb-project-ghost-card"
              onClick={() => { clearError(); setShowCreate(true); }}
            >
              <span className="tb-icon-chip" aria-hidden="true">
                <Plus size={18} />
              </span>
              <span>New project</span>
            </button>
          )}
        </div>
      )}

      {pagination && (
        <div className="tb-projects-footer">
          <Pagination
            showWhenSinglePage
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            pageSize={pagination.limit}
            disabled={loading}
            onPageChange={onPageChange}
          />
        </div>
      )}

      <Modal open={showCreate} title="Create project" onClose={() => { if (!creating) setShowCreate(false); }}>
        <ProjectForm
          submitting={creating}
          submitLabel="Create project"
          onCancel={() => { if (!creating) setShowCreate(false); }}
          onSubmit={handleCreate}
        />
        {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
      </Modal>

      <Modal open={!!editing} title="Edit project" onClose={() => { if (!updating) setEditing(null); }}>
        <ProjectForm
          initial={editing}
          submitting={updating}
          submitLabel="Save changes"
          onCancel={() => { if (!updating) setEditing(null); }}
          onSubmit={handleUpdate}
        />
        {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
      </Modal>

      <Modal open={!!pendingDelete} title="Delete project" onClose={() => { if (!deleting) setPendingDelete(null); }}>
        <div style={{ display: 'grid', gap: 14 }}>
          <p style={{ margin: 0, fontSize: 14, color: '#4A4E6C', lineHeight: 1.5 }}>
            Delete <strong style={{ color: '#181A2C' }}>{pendingDelete?.name}</strong>? This action cannot be undone.
          </p>
          {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-ghost" disabled={deleting} onClick={() => setPendingDelete(null)} style={{ minHeight: 38, padding: '0 14px' }}>
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDelete()}
              style={{ minHeight: 38, padding: '0 14px', borderRadius: 10, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', cursor: deleting ? 'not-allowed' : 'pointer', opacity: deleting ? 0.7 : 1 }}
            >
              {deleting ? 'Deleting...' : 'Delete project'}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
