import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { CardGridSkeleton } from '../../../components/ui/Skeleton';
import { runSummarySwr } from '../../../lib/swr-cache';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectApi } from '../api/project.api';
import type { SharedProjectItem } from '../types/project.types';

export function SharedWithMePage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);

  const [projects, setProjects] = useState<SharedProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    runSummarySwr<SharedProjectItem[]>(
      `shared-projects:${token ?? 'anon'}`,
      async () => (await projectApi.listShared(token)).data,
      {
        isCancelled: () => cancelled,
        onData: (res) => setProjects(res),
        onLoadingChange: (isLoading) => setLoading(isLoading),
        onError: (err) =>
          setError(err instanceof Error ? err.message : 'Failed to load shared projects'),
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return <CardGridSkeleton count={3} />;
  }

  return (
    <div style={{ display: 'grid', gap: 18, maxWidth: 1120 }}>
      <div>
        <div className="crumb" style={{ textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>
          Personal Collaboration
        </div>
        <h1 className="title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Share2 size={24} color="#4F46E5" />
          Shared with me
        </h1>
        <div className="muted" style={{ marginTop: 4 }}>
          Personal projects created by other users that you were specifically invited to collaborate on.
        </div>
      </div>

      {error && <div style={{ color: '#B91C1C', fontSize: 14 }}>{error}</div>}

      {projects.length === 0 ? (
        <div
          style={{
            background: '#fff',
            border: '1px solid #E7E5DF',
            borderRadius: 16,
            padding: 24,
            color: '#6A6E85',
            fontSize: 14,
          }}
        >
          No personal projects have been shared with you yet.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {projects.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() =>
                navigate(`/organizations/${project.organizationId}/projects/${project.id}`)
              }
              style={{
                textAlign: 'left',
                background: '#fff',
                border: '1px solid #E7E5DF',
                borderRadius: 14,
                padding: 18,
                display: 'grid',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: '#EEEDFB', color: '#3B36C4' }}>
                  {project.role}
                </span>
                <span style={{ fontSize: 12, color: '#6A6E85' }}>{project.status}</span>
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#1B1D2A' }}>{project.name}</div>
              <div style={{ fontSize: 13, color: '#6A6E85', minHeight: 18 }}>
                {project.description || 'No description'}
              </div>
              <div style={{ fontSize: 12, color: '#4A4E63', marginTop: 4 }}>
                Owner workspace: <strong>{project.workspaceName}</strong>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
