import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../../components/ui/Modal';
import { CardGridSkeleton } from '../../../components/ui/Skeleton';
import { ProjectCard } from '../components/ProjectCard';
import { ProjectForm } from '../components/ProjectForm';
import { useProjectStore } from '../store/project.store';
import type { CreateProjectInput, Project, ProjectPriority, ProjectStatus } from '../types/project.types';

interface OrganizationProjectsSectionProps {
  organizationId: string;
  canManage: boolean;
}

const statusOptions: Array<ProjectStatus | 'All'> = ['All', 'Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'];
const priorityOptions: Array<ProjectPriority | 'All'> = ['All', 'Low', 'Medium', 'High', 'Urgent'];

export function OrganizationProjectsSection({ organizationId, canManage }: OrganizationProjectsSectionProps) {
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
    setQuery({ page: 1, search: undefined, status: undefined, priority: undefined });
    void fetchProjects(organizationId, { page: 1, limit: 12, search: undefined, status: undefined, priority: undefined });
  }, [organizationId, fetchProjects, setQuery]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const trimmed = search.trim();
      if ((query.search ?? '') === trimmed) return;
      void fetchProjects(organizationId, { page: 1, search: trimmed || undefined });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [search, organizationId, fetchProjects, query.search]);

  const totalLabel = useMemo(() => {
    if (!pagination) return `${projects.length} projects`;
    return `${pagination.total} project${pagination.total === 1 ? '' : 's'}`;
  }, [pagination, projects.length]);

  async function handleCreate(input: CreateProjectInput) {
    clearError();
    const created = await createProject(organizationId, input);
    if (created) {
      setShowCreate(false);
      navigate(`/organizations/${organizationId}/projects/${created.id}/board`);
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
      void fetchProjects(organizationId, { page: nextPage });
    }
  }

  function onStatusChange(value: ProjectStatus | 'All') {
    void fetchProjects(organizationId, { page: 1, status: value === 'All' ? undefined : value });
  }

  function onPriorityChange(value: ProjectPriority | 'All') {
    void fetchProjects(organizationId, { page: 1, priority: value === 'All' ? undefined : value });
  }

  function onPageChange(page: number) {
    void fetchProjects(organizationId, { page });
  }

  return (
    <section style={{ background: '#fff', border: '1px solid #E7E5E0', borderRadius: 16, padding: 24, display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, color: '#1B1D2A' }}>Projects</h2>
          <div style={{ fontSize: 13, color: '#6A6E85', marginTop: 4 }}>{totalLabel}</div>
        </div>
        {canManage && (
          <button className="btn-primary" onClick={() => { clearError(); setShowCreate(true); }} style={{ minHeight: 38, padding: '0 14px' }}>
            + New project
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1.4fr) repeat(2, minmax(140px, 1fr))', gap: 10 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search projects..."
          aria-label="Search projects"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
        />
        <select
          value={query.status ?? 'All'}
          onChange={(e) => onStatusChange(e.target.value as ProjectStatus | 'All')}
          aria-label="Filter by status"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, background: '#fff' }}
        >
          {statusOptions.map((opt) => <option key={opt} value={opt}>{opt === 'All' ? 'All statuses' : opt}</option>)}
        </select>
        <select
          value={query.priority ?? 'All'}
          onChange={(e) => onPriorityChange(e.target.value as ProjectPriority | 'All')}
          aria-label="Filter by priority"
          style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, background: '#fff' }}
        >
          {priorityOptions.map((opt) => <option key={opt} value={opt}>{opt === 'All' ? 'All priorities' : opt}</option>)}
        </select>
      </div>

      {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}

      {loading ? (
        <CardGridSkeleton count={3} label="Loading projects" />
      ) : projects.length === 0 ? (
        <div style={{ padding: '24px 0', color: '#6A6E85', fontSize: 14, border: '1px dashed #DDDBD3', borderRadius: 12, textAlign: 'center' }}>
          No projects found.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              canManage={canManage}
              onEdit={(p) => { clearError(); setEditing(p); }}
              onDelete={(p) => { clearError(); setPendingDelete(p); }}
            />
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 13, color: '#6A6E85' }}>
            Page {pagination.page} of {pagination.totalPages}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn-ghost"
              disabled={pagination.page <= 1 || loading}
              onClick={() => onPageChange(pagination.page - 1)}
              style={{ minHeight: 34, padding: '0 12px' }}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => onPageChange(pagination.page + 1)}
              style={{ minHeight: 34, padding: '0 12px' }}
            >
              Next
            </button>
          </div>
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
          <p style={{ margin: 0, fontSize: 14, color: '#4A4E63', lineHeight: 1.5 }}>
            Delete <strong style={{ color: '#1B1D2A' }}>{pendingDelete?.name}</strong>? This action cannot be undone.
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
