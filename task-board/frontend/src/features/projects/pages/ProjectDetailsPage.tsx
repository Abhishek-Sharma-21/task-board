import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown, Plus, Search } from 'lucide-react';
import { ProjectDetailsSkeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/store/auth.store';
import { BoardFormModal } from '../../boards/components/BoardModals';
import { BoardPage } from '../../boards/pages/BoardPage';
import { useBoardStore } from '../../boards/store/boards.store';
import type { BoardWithColumns } from '../../boards/types/board.types';
import { organizationApi } from '../../organizations/api/organization.api';
import type { OrganizationDetails } from '../../organizations/types/organization.types';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { useTaskStore } from '../../tasks/store/tasks.store';
import { projectApi } from '../api/project.api';
import { ProjectChatSection } from '../components/ProjectChatSection';
import { ProjectFilesSection } from '../components/ProjectFilesSection';
import { ProjectMembersSection } from '../components/ProjectMembersSection';
import { ProjectSettingsSection } from '../components/ProjectSettingsSection';
import type { Project, ProjectMember } from '../types/project.types';

const MAX_PINNED_BOARD_TABS = 3;

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

type ProjectSectionTab = 'Board' | 'Chat' | 'Files' | 'Members' | 'Settings';

export function ProjectDetailsPage() {
  const params = useParams<{ organizationId?: string; projectId: string }>();
  const projectId = params.projectId;
  const organizationIdFromRoute = params.organizationId;
  const isPersonalRoute = !organizationIdFromRoute;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const preferredBoardId = searchParams.get('boardId') ?? undefined;
  const preferredBoardIdRef = useRef(preferredBoardId);
  preferredBoardIdRef.current = preferredBoardId;
  const token = useAuthStore((s) => s.accessToken);
  const currentUserId = useAuthStore((s) => s.user?.id);

  // For personal route, get personalWorkspace from store
  const {
    personalWorkspace,
    loading: workspacesLoading,
    error: workspacesError,
    workspacesFetchedAt,
    fetchWorkspaces,
  } = useOrganizationStore();

  const {
    boards,
    currentBoard,
    creating: boardCreating,
    fetchBoards,
    hydrateBoards,
    createBoard,
    setCurrentBoard,
  } = useBoardStore();
  const hydrateBoardWorkspace = useTaskStore((s) => s.hydrateBoardWorkspace);

  const [project, setProject] = useState<Project | null>(null);
  const [organization, setOrganization] = useState<OrganizationDetails | null>(null);
  const [preloadedBoardId, setPreloadedBoardId] = useState<string | null>(null);
  const [preloadedMembers, setPreloadedMembers] = useState<ProjectMember[] | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ProjectSectionTab>(() => {
    const rawTab = searchParams.get('tab')?.toLowerCase();
    if (rawTab === 'chat') return 'Chat';
    if (rawTab === 'files') return 'Files';
    if (rawTab === 'members') return 'Members';
    if (rawTab === 'settings') return 'Settings';
    return 'Board';
  });
  const [showNewBoardModal, setShowNewBoardModal] = useState(false);

  useEffect(() => {
    const rawTab = searchParams.get('tab')?.toLowerCase();
    if (rawTab === 'chat') setTab('Chat');
    else if (rawTab === 'files') setTab('Files');
    else if (rawTab === 'members') setTab('Members');
    else if (rawTab === 'settings') setTab('Settings');
    else if (rawTab === 'board') setTab('Board');
  }, [searchParams]);

  // Overflow board switcher for projects with many boards
  const [boardsMenuOpen, setBoardsMenuOpen] = useState(false);
  const [boardSearch, setBoardSearch] = useState('');
  const boardsMenuRef = useRef<HTMLDivElement | null>(null);

  // Anyone authorized to view the project can see the Members tab.
  // Write permissions (add/remove/change role) are gated inside ProjectMembersSection.
  const canViewMembers = !!project;

  const secondaryTabs: Array<Exclude<ProjectSectionTab, 'Board'>> = canViewMembers
    ? ['Chat', 'Files', 'Settings', 'Members']
    : ['Chat', 'Files', 'Settings'];

  useEffect(() => {
    if (!canViewMembers && tab === 'Members') {
      setTab('Board');
    }
  }, [canViewMembers, tab]);

  useEffect(() => {
    if (!boardsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (boardsMenuRef.current && !boardsMenuRef.current.contains(e.target as Node)) {
        setBoardsMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBoardsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [boardsMenuOpen]);

  const personalWorkspaceId = personalWorkspace?.id;

  useEffect(() => {
    if (!isPersonalRoute || personalWorkspaceId || workspacesLoading || workspacesFetchedAt !== null) {
      return;
    }
    void fetchWorkspaces();
  }, [isPersonalRoute, personalWorkspaceId, workspacesLoading, workspacesFetchedAt, fetchWorkspaces]);

  const canUseCombinedLoad = typeof projectApi.getWorkspace === 'function';
  const legacyOrgIdForEffect = canUseCombinedLoad
    ? null
    : (organizationIdFromRoute ?? personalWorkspaceId ?? null);
  const legacyWorkspacesPending = canUseCombinedLoad
    ? false
    : workspacesLoading;
  const legacyWorkspacesError = canUseCombinedLoad ? null : workspacesError;
  const legacyWorkspacesFetchedAt = canUseCombinedLoad ? null : workspacesFetchedAt;

  useEffect(() => {
    if (!projectId) return;

    if (!canUseCombinedLoad && isPersonalRoute && !personalWorkspaceId) {
      if (!legacyWorkspacesPending && (legacyWorkspacesFetchedAt !== null || legacyWorkspacesError)) {
        setError(legacyWorkspacesError ?? 'Personal workspace not found');
        setLoading(false);
      }
      return;
    }

    if (!canUseCombinedLoad && !legacyOrgIdForEffect) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setPreloadedBoardId(null);
    setPreloadedMembers(undefined);

    if (canUseCombinedLoad) {
      void (async () => {
        try {
          const workspace = await projectApi.getWorkspace(
            projectId,
            preferredBoardIdRef.current,
            token,
          );
          if (cancelled) return;
          setProject(workspace.project);
          setOrganization(workspace.organization);
          hydrateBoards(
            projectId,
            workspace.boards,
            workspace.selectedBoardId ?? preferredBoardIdRef.current,
          );
          if (workspace.selectedBoardId) {
            hydrateBoardWorkspace(
              projectId,
              workspace.selectedBoardId,
              workspace.tasks,
              workspace.labels,
            );
          }
          setPreloadedBoardId(workspace.selectedBoardId);
          setPreloadedMembers(workspace.members);
        } catch (err) {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : 'Failed to load project');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    } else {
      void (async () => {
        try {
          const [projectRes, orgRes] = await Promise.all([
            projectApi.getById(legacyOrgIdForEffect!, projectId, token),
            organizationApi.getById(legacyOrgIdForEffect!, token).catch(() => null),
          ]);
          if (cancelled) return;
          setProject(projectRes);
          setOrganization(orgRes);
        } catch (err) {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : 'Failed to load project');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      void fetchBoards(projectId, preferredBoardIdRef.current);
    }

    return () => {
      cancelled = true;
    };
  }, [
    projectId,
    canUseCombinedLoad,
    isPersonalRoute,
    legacyOrgIdForEffect,
    legacyWorkspacesPending,
    legacyWorkspacesError,
    legacyWorkspacesFetchedAt,
    personalWorkspaceId,
    token,
    fetchBoards,
    hydrateBoards,
    hydrateBoardWorkspace,
  ]);

  const activeBoard = currentBoard ?? boards[0] ?? null;

  const selectBoard = (nextBoard: BoardWithColumns) => {
    setCurrentBoard(nextBoard);
    setTab('Board');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('boardId', nextBoard.id);
        return next;
      },
      { replace: true },
    );
  };

  const visibleBoards = useMemo<BoardWithColumns[]>(() => {
    if (boards.length <= MAX_PINNED_BOARD_TABS) return boards;
    const pinned = boards.slice(0, MAX_PINNED_BOARD_TABS);
    if (activeBoard && !pinned.some((b) => b.id === activeBoard.id)) {
      return [...boards.slice(0, MAX_PINNED_BOARD_TABS - 1), activeBoard];
    }
    return pinned;
  }, [boards, activeBoard]);

  const filteredMenuBoards = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    if (!q) return boards;
    return boards.filter((b) => b.name.toLowerCase().includes(q));
  }, [boards, boardSearch]);

  if (loading) return <ProjectDetailsSkeleton />;

  if (error || !project || !projectId) {
    const fallbackOrgId = organizationIdFromRoute ?? personalWorkspaceId;
    return (
      <div style={{ padding: 24, display: 'grid', gap: 12 }}>
        <div style={{ color: '#B91C1C' }}>{error ?? 'Project not found'}</div>
        <button
          className="btn-ghost"
          onClick={() =>
            navigate(
              isPersonalRoute
                ? '/personal/projects'
                : fallbackOrgId
                  ? `/organizations/${fallbackOrgId}`
                  : '/board',
            )
          }
          style={{ width: 'fit-content', minHeight: 38, padding: '0 14px' }}
        >
          Back
        </button>
      </div>
    );
  }

  // Compute the effective organizationId for navigation
  const effectiveOrgId = organizationIdFromRoute ?? personalWorkspaceId ?? project.organizationId;
  const isPersonalProject =
    isPersonalRoute ||
    organization?.workspaceType === 'PERSONAL' ||
    project.workspaceType === 'PERSONAL';
  const currentProjectMember = preloadedMembers?.find(
    (member) => member.userId === currentUserId,
  );
  const isPersonalOwner = organization?.ownerId === currentUserId;
  const isOrganizationAdmin =
    organization?.role === 'Owner' || organization?.role === 'Admin';
  const canCreateProjectContent = isPersonalProject
    ? isPersonalOwner || Boolean(currentProjectMember?.canCreate)
    : isOrganizationAdmin ||
      Boolean(
        currentProjectMember &&
          currentProjectMember.role !== 'Viewer' &&
          currentProjectMember.canCreate,
      );
  const canDeleteProjectContent = isPersonalProject
    ? isPersonalOwner || Boolean(currentProjectMember?.canDelete)
    : isOrganizationAdmin ||
      Boolean(
        currentProjectMember &&
          currentProjectMember.role !== 'Viewer' &&
          currentProjectMember.canDelete,
      );
  const canManageProject =
    organization?.role === 'Owner' ||
    organization?.role === 'Admin' ||
    (isPersonalProject && isPersonalOwner);

  const hasOverflowBoards = boards.length > MAX_PINNED_BOARD_TABS;

  const workspaceName = isPersonalProject
    ? isPersonalOwner
      ? personalWorkspace?.name ?? 'My Space'
      : organization?.name ?? 'Shared with me'
    : organization?.name ?? 'Organization';
  const backRoute = isPersonalProject
    ? isPersonalOwner
      ? '/personal/projects'
      : '/shared-with-me'
    : `/organizations/${effectiveOrgId}`;
  const backLabel = isPersonalProject
    ? isPersonalOwner
      ? '← Back to personal projects'
      : '← Back to shared projects'
    : '← Back to organization';
  return (
    <div style={{ padding: 24, maxWidth: 1200, display: 'grid', gap: 20 }}>
      <button
        className="btn-ghost"
        onClick={() => navigate(backRoute)}
        style={{ width: 'fit-content', minHeight: 36, padding: '0 12px' }}
      >
        {backLabel}
      </button>

      <div style={{ background: '#fff', border: '1px solid #E6E2F5', borderRadius: 16, padding: 24, display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 13, color: '#6C7090', marginBottom: 4 }}>
              {workspaceName} / Project
            </div>
            <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.2, color: '#181A2C' }}>{project.name}</h1>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: '#E0E7FF', color: '#3730A3' }}>{project.status}</span>
            <span style={{ fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: '#FEF9C3', color: '#854D0E' }}>{project.priority}</span>
            {project.archivedAt && (
              <span style={{ fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: '#F3F4F6', color: '#4B5563' }}>
                Archived
              </span>
            )}
          </div>
        </div>

        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: '#4A4E6C' }}>
          {project.description || 'No description'}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, fontSize: 14, color: '#4A4E6C' }}>
          <div><span style={{ fontWeight: 600 }}>Start:</span> {formatDate(project.startDate)}</div>
          <div><span style={{ fontWeight: 600 }}>Due:</span> {formatDate(project.dueDate)}</div>
          <div><span style={{ fontWeight: 600 }}>Created:</span> {formatDate(project.createdAt)}</div>
        </div>
      </div>

      {/* Same-level tabs: pinned board tabs + searchable All Boards overflow + New Board + My Tasks + Settings + Members */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {visibleBoards.length > 0 ? (
          visibleBoards.map((b) => {
            const isActive = tab === 'Board' && activeBoard?.id === b.id;
            return (
              <button
                key={b.id}
                type="button"
                className={`chip ${isActive ? 'on' : ''}`}
                onClick={() => selectBoard(b)}
              >
                {b.name}
                {b.isDefault && boards.length > 1 ? ' ★' : ''}
              </button>
            );
          })
        ) : (
          <button
            type="button"
            className={`chip ${tab === 'Board' ? 'on' : ''}`}
            onClick={() => setTab('Board')}
          >
            Board
          </button>
        )}

        {hasOverflowBoards && (
          <div ref={boardsMenuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="chip"
              aria-expanded={boardsMenuOpen}
              onClick={() => {
                setBoardSearch('');
                setBoardsMenuOpen((open) => !open);
              }}
            >
              All Boards ({boards.length}) <ChevronDown size={14} />
            </button>

            {boardsMenuOpen && (
              <div
                role="menu"
                aria-label="All project boards"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  width: 280,
                  background: '#fff',
                  border: '1px solid #E6E2F5',
                  borderRadius: 12,
                  boxShadow: '0 14px 32px rgba(24, 26, 44,.14)',
                  padding: 10,
                  zIndex: 40,
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div style={{ position: 'relative' }}>
                  <Search
                    size={14}
                    style={{
                      position: 'absolute',
                      left: 9,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: '#6C7090',
                    }}
                  />
                  <input
                    autoFocus
                    value={boardSearch}
                    onChange={(e) => setBoardSearch(e.target.value)}
                    placeholder="Find a board..."
                    style={{
                      width: '100%',
                      padding: '6px 8px 6px 28px',
                      borderRadius: 8,
                      border: '1px solid #DCD7EE',
                      fontSize: 13,
                    }}
                  />
                </div>

                <div style={{ maxHeight: 260, overflowY: 'auto', display: 'grid', gap: 4 }}>
                  {filteredMenuBoards.length === 0 ? (
                    <div className="muted" style={{ padding: 10, textAlign: 'center', fontSize: 12 }}>
                      No boards match &ldquo;{boardSearch}&rdquo;
                    </div>
                  ) : (
                    filteredMenuBoards.map((b) => {
                      const selected = activeBoard?.id === b.id && tab === 'Board';
                      return (
                        <button
                          key={b.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            selectBoard(b);
                            setBoardsMenuOpen(false);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '8px 10px',
                            borderRadius: 8,
                            border: 0,
                            background: selected ? '#EEEBFF' : 'transparent',
                            color: selected ? '#4D38D6' : '#181A2C',
                            fontWeight: selected ? 600 : 500,
                            fontSize: 13,
                            textAlign: 'left',
                            width: '100%',
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {b.name}
                          </span>
                          {b.isDefault && (
                            <span className="pill" style={{ fontSize: 10, padding: '2px 6px' }}>
                              Default
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {canCreateProjectContent && (
          <button
            type="button"
            className="chip"
            disabled={boardCreating}
            onClick={() => setShowNewBoardModal(true)}
            style={{
              borderStyle: 'dashed',
              borderColor: '#5E4AE8',
              color: '#5E4AE8',
              fontWeight: 600,
            }}
          >
            <Plus size={14} /> New Board
          </button>
        )}

        <span className="divider" />

        <button
          type="button"
          className="chip"
          onClick={() =>
            navigate(
              isPersonalProject
                ? `/personal/projects/${projectId}/tasks`
                : `/organizations/${effectiveOrgId}/projects/${projectId}/tasks`,
            )
          }
        >
          My Tasks
        </button>

        {secondaryTabs.map((t) => (
          <button
            key={t}
            className={`chip ${tab === t ? 'on' : ''}`}
            onClick={() => {
              if (t === 'Members') {
                setPreloadedMembers(undefined);
              }
              setTab(t);
            }}
            type="button"
          >
            {t}
          </button>
        ))}
      </div>

      <div style={{ background: '#fff', border: '1px solid #E6E2F5', borderRadius: 16, padding: 24 }}>
        {tab === 'Board' && (
          <BoardPage
            organizationId={effectiveOrgId}
            projectId={projectId}
            isPersonal={isPersonalProject}
            embeddedTabs
            preloadedBoardId={preloadedBoardId}
            preloadedMembers={preloadedMembers}
          />
        )}
        {tab === 'Chat' && (
          <ProjectChatSection
            projectId={projectId}
            organizationId={effectiveOrgId}
            isPersonal={isPersonalProject}
            preloadedMembers={preloadedMembers}
          />
        )}
        {tab === 'Files' && (
          <ProjectFilesSection
            projectId={projectId}
            canManageFiles={canManageProject}
            canUploadFiles={canCreateProjectContent}
            canDeleteFiles={canDeleteProjectContent}
            isPersonal={isPersonalProject}
          />
        )}
        {tab === 'Members' && (
          <ProjectMembersSection
            projectId={projectId}
            organizationId={effectiveOrgId}
            workspaceType={organization?.workspaceType ?? project.workspaceType}
            organizationRole={organization?.role}
            isPersonalOwner={isPersonalOwner}
          />
        )}
        {tab === 'Settings' && (
          <ProjectSettingsSection
            project={project}
            organizationId={effectiveOrgId}
            canManage={canManageProject}
            onUpdated={(updated) => setProject(updated)}
            onDeleted={() =>
              navigate(
                isPersonalRoute
                  ? '/personal/projects'
                  : `/organizations/${effectiveOrgId}`,
                { replace: true },
              )
            }
          />
        )}
      </div>

      <BoardFormModal
        open={showNewBoardModal}
        mode="create"
        submitting={boardCreating}
        onClose={() => setShowNewBoardModal(false)}
        onSubmit={async (values) => {
          const created = await createBoard(projectId, values);
          if (created) {
            selectBoard(created);
            setShowNewBoardModal(false);
          }
        }}
      />
    </div>
  );
}
