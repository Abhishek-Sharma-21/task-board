import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { Pagination, paginateItems } from '../../../components/ui/Pagination';
import { ProjectsPageSkeleton } from '../../../components/ui/Skeleton';
import { runSummarySwr } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi } from '../api/project.api';
import type { SharedProjectItem } from '../types/project.types';

const SHARED_PROJECTS_PAGE_SIZE = 8;

export function SharedWithMePage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);

  const [projects, setProjects] = useState<SharedProjectItem[]>([]);
  const [serverPagination, setServerPagination] = useState<{
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    runSummarySwr<{
      data: SharedProjectItem[];
      pagination?: { total: number; page: number; limit: number; totalPages: number };
    }>(
      `shared-projects:${token ?? 'anon'}:${page}`,
      () => projectApi.listShared(token, { page, limit: SHARED_PROJECTS_PAGE_SIZE }),
      {
        isCancelled: () => cancelled,
        onData: (res) => {
          setProjects(res.data);
          setServerPagination(res.pagination ?? null);
          setHasLoaded(true);
        },
        onLoadingChange: (isLoading) => setLoading(isLoading),
        onError: (err) => {
          setError(err instanceof Error ? err.message : 'Failed to load shared projects');
          setHasLoaded(true);
        },
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token, page]);

  const paged = serverPagination
    ? {
        items: projects,
        page: serverPagination.page,
        totalPages: serverPagination.totalPages,
        total: serverPagination.total,
      }
    : paginateItems(projects, page, SHARED_PROJECTS_PAGE_SIZE);

  if (loading && !hasLoaded) {
    return <ProjectsPageSkeleton variant="compact" />;
  }

  return (
    <div className="tb-projects-shell">
      <div className="tb-dash-hero" style={{ padding: '16px 22px' }}>
        <div>
          <span className="landing-pill" style={{ fontSize: 11, padding: '3px 10px', marginBottom: 8 }}>
            Personal Collaboration
          </span>
          <h1 className="title" style={{ margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.03em', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Share2 size={22} color="#5E4AE8" />
            Shared with me
          </h1>
          <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
            Personal projects created by other users that you were specifically invited to collaborate on.
          </div>
        </div>
      </div>

      {error && <div style={{ color: '#B91C1C', fontSize: 14 }}>{error}</div>}

      <div className="tb-projects-panel">
        {projects.length === 0 ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px dashed #DCD7EE',
              borderRadius: 16,
              background: '#FCFBFF',
              padding: 24,
              color: '#6C7090',
              fontSize: 14,
              textAlign: 'center',
            }}
          >
            No personal projects have been shared with you yet.
          </div>
        ) : (
          <>
            <div className="tb-projects-grid">
              {paged.items.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className="tb-project-card"
                  onClick={() =>
                    navigate(`/organizations/${project.organizationId}/projects/${project.id}`)
                  }
                  style={{ textAlign: 'left', padding: 16, gap: 8, minHeight: 168 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className="pill">{project.role}</span>
                    <span style={{ fontSize: 12, color: '#6C7090' }}>{project.status}</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#181A2C' }}>{project.name}</div>
                  <div style={{ fontSize: 13, color: '#6C7090', minHeight: 18 }}>
                    {project.description || 'No description'}
                  </div>
                  <div style={{ fontSize: 12, color: '#4A4E6C', marginTop: 'auto', paddingTop: 4 }}>
                    Owner workspace: <strong>{project.workspaceName}</strong>
                  </div>
                </button>
              ))}
            </div>
            <div className="tb-projects-footer">
              <Pagination
                showWhenSinglePage
                page={paged.page}
                totalPages={paged.totalPages}
                total={paged.total}
                pageSize={SHARED_PROJECTS_PAGE_SIZE}
                onPageChange={setPage}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
