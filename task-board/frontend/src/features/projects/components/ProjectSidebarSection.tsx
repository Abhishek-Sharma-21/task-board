import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SidebarNavSkeleton } from '../../../components/ui/Skeleton';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { useProjectSidebarStore } from '../store/project-sidebar.store';

export function ProjectSidebarSection() {
  const navigate = useNavigate();
  const { organizationId, projectId } = useParams<{ organizationId?: string; projectId?: string }>();
  const memberships = useOrganizationStore((s) => s.memberships);
  const selectedOrganizationId = useOrganizationStore((s) => s.selectedOrganizationId);
  const { projects, loading, fetchProjects, reset } = useProjectSidebarStore();

  const activeOrgId = organizationId ?? selectedOrganizationId;
  const activeMembership = memberships.find((m) => m.organization.id === activeOrgId);

  useEffect(() => {
    if (!activeOrgId) {
      reset();
      return;
    }
    void fetchProjects(activeOrgId);
  }, [activeOrgId, fetchProjects, reset]);

  return (
    <>
      <div className="sec">Projects</div>

      {!activeOrgId && <div className="nav" style={{ color: '#6A6E85', cursor: 'default' }}>Select an organization</div>}
      {activeOrgId && loading && <SidebarNavSkeleton count={3} />}
      {activeOrgId && !loading && projects.length === 0 && (
        <div className="nav" style={{ color: '#6A6E85', cursor: 'default' }}>No projects yet</div>
      )}

      {activeOrgId &&
        projects.map((project) => {
          const active = projectId === project.id;
          return (
            <button
              key={project.id}
              className="nav"
              style={active ? { background: '#E8E7F6', color: '#3B36C4' } : undefined}
              onClick={() => navigate(`/organizations/${activeOrgId}/projects/${project.id}`)}
              title={project.description ?? project.name}
            >
              <span className="dot" style={{ background: active ? '#4F46E5' : '#A8A5D6' }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.name}</span>
              <b>{project.status === 'On Hold' ? 'Hold' : project.status.slice(0, 4)}</b>
            </button>
          );
        })}

      {activeOrgId && activeMembership && (
        <button className="nav" style={{ color: '#6A6E85' }} onClick={() => navigate(`/organizations/${activeOrgId}`)}>
          Manage in organization
        </button>
      )}
    </>
  );
}
