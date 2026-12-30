import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ProjectsPageSkeleton } from '../../../components/ui/Skeleton';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { OrganizationProjectsSection } from '../components/OrganizationProjectsSection';

interface WorkspaceProjectsPageProps {
  scope: 'organization' | 'personal';
}

export function WorkspaceProjectsPage({ scope }: WorkspaceProjectsPageProps) {
  const {
    personalWorkspace,
    memberships,
    selectedOrganizationId,
    loading,
    fetchWorkspaces,
  } = useOrganizationStore();

  useEffect(() => {
    if (!personalWorkspace && !loading) {
      void fetchWorkspaces();
    }
  }, [personalWorkspace, loading, fetchWorkspaces]);

  if (scope === 'personal') {
    if (!personalWorkspace && loading) {
      return <ProjectsPageSkeleton />;
    }

    if (!personalWorkspace) {
      return (
        <div
          style={{
            background: '#fff',
            border: '1px solid #E6E2F5',
            borderRadius: 16,
            padding: 24,
            maxWidth: 640,
            color: '#6C7090',
            fontSize: 14,
          }}
        >
          Personal workspace unavailable. Please refresh the page to try again.
        </div>
      );
    }

    return (
      <div className="workspace-projects-page tb-projects-shell">
        <div className="tb-dash-hero" style={{ padding: '16px 22px' }}>
          <div>
            <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
              Personal Workspace
            </span>
            <h1 className="title" style={{ margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.03em' }}>
              Personal Projects
            </h1>
            <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
              Private projects inside {personalWorkspace.name}. You can invite specific collaborators inside any project&apos;s Members tab.
            </div>
          </div>
        </div>
        <OrganizationProjectsSection organizationId={personalWorkspace.id} canManage workspaceType="PERSONAL" />
      </div>
    );
  }

  const activeMembership =
    memberships.find((m) => m.organization.id === selectedOrganizationId) ?? memberships[0] ?? null;

  if (loading && !activeMembership) {
    return <ProjectsPageSkeleton />;
  }

  if (!activeMembership) {
    return (
      <div
        style={{
          background: '#fff',
          border: '1px solid #E6E2F5',
          borderRadius: 16,
          padding: 24,
          maxWidth: 640,
          display: 'grid',
          gap: 12,
        }}
      >
        <h1 className="title" style={{ fontSize: 22 }}>No organization selected</h1>
        <p style={{ margin: 0, color: '#4A4E6C', fontSize: 14 }}>
          Join an organization from Invitations or create a new organization from the sidebar to collaborate on team projects.
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to="/invitations" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
            View Invitations
          </Link>
          <Link to="/personal/projects" className="chip" style={{ textDecoration: 'none' }}>
            Go to Personal Projects
          </Link>
        </div>
      </div>
    );
  }

  const canManage = activeMembership.role === 'Owner' || activeMembership.role === 'Admin';

  return (
    <div className="workspace-projects-page tb-projects-shell">
      <div className="tb-dash-hero" style={{ padding: '16px 22px' }}>
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
            {activeMembership.organization.name}
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.03em' }}>
            Organization Projects
          </h1>
          <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
            Shared team projects in {activeMembership.organization.name}.
          </div>
        </div>
      </div>
      <OrganizationProjectsSection
        organizationId={activeMembership.organization.id}
        canManage={canManage}
        workspaceType="ORGANIZATION"
      />
    </div>
  );
}
