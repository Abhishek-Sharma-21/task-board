import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectStore } from '../store/project.store';
import type { Project } from '../types/project.types';
import { ProjectSettingsSection } from './ProjectSettingsSection';

const baseProject: Project = {
  id: 'proj-1',
  organizationId: 'org-1',
  name: 'Poultz',
  description: 'Initial description',
  coverImageUrl: null,
  status: 'Active',
  priority: 'Medium',
  startDate: '2026-11-18T00:00:00.000Z',
  dueDate: null,
  createdById: 'user-1',
  archivedAt: null,
  createdAt: '2026-11-26T00:00:00.000Z',
  updatedAt: '2026-11-26T00:00:00.000Z',
};

describe('ProjectSettingsSection', () => {
  const updateProject = vi.fn();
  const deleteProject = vi.fn();
  const onUpdated = vi.fn();
  const onDeleted = vi.fn();

  beforeEach(() => {
    updateProject.mockResolvedValue({ ...baseProject, name: 'Poultz v2', status: 'On Hold' });
    deleteProject.mockResolvedValue(true);

    useProjectStore.setState({
      updating: false,
      deleting: false,
      error: null,
      updateProject,
      deleteProject,
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('updates project settings and calls onUpdated', async () => {
    render(
      <ProjectSettingsSection
        project={baseProject}
        organizationId="org-1"
        canManage
        onUpdated={onUpdated}
        onDeleted={onDeleted}
      />,
    );

    fireEvent.change(screen.getByLabelText('Project name'), {
      target: { value: 'Poultz v2' },
    });
    fireEvent.change(screen.getByLabelText('Status'), {
      target: { value: 'On Hold' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledWith(
        'org-1',
        'proj-1',
        expect.objectContaining({
          name: 'Poultz v2',
          status: 'On Hold',
        }),
      );
    });
    expect(onUpdated).toHaveBeenCalled();
  });

  it('archives project when Archive project is clicked', async () => {
    updateProject.mockResolvedValue({
      ...baseProject,
      archivedAt: '2026-12-07T00:00:00.000Z',
    });

    render(
      <ProjectSettingsSection
        project={baseProject}
        organizationId="org-1"
        canManage
        onUpdated={onUpdated}
        onDeleted={onDeleted}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Archive project/i }));

    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledWith('org-1', 'proj-1', {
        archived: true,
      });
    });
  });

  it('requires typing project name before deleting', async () => {
    render(
      <ProjectSettingsSection
        project={baseProject}
        organizationId="org-1"
        canManage
        onUpdated={onUpdated}
        onDeleted={onDeleted}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Delete project/i }));
    const confirmButton = screen.getByRole('button', { name: 'Permanently delete' }) as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Confirm project name'), {
      target: { value: 'Poultz' },
    });
    expect(confirmButton.disabled).toBe(false);

    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deleteProject).toHaveBeenCalledWith('org-1', 'proj-1');
    });
    expect(onDeleted).toHaveBeenCalled();
  });

  it('renders read-only view for non-admin members', () => {
    render(
      <ProjectSettingsSection
        project={baseProject}
        organizationId="org-1"
        canManage={false}
        onUpdated={onUpdated}
        onDeleted={onDeleted}
      />,
    );

    expect(screen.getByText(/You have read-only access/i)).toBeTruthy();
    expect((screen.getByLabelText('Project name') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Delete project/i })).toBeNull();
  });
});
