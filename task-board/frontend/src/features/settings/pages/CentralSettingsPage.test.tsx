import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/store/auth.store';
import { useOrganizationStore } from '../../organizations/store/organization.store';
import { CentralSettingsPage } from './CentralSettingsPage';

const personalWorkspace = {
  id: 'ws-p1',
  name: 'My Space',
  description: 'Private area',
  workspaceType: 'PERSONAL' as const,
  ownerId: 'u1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const orgMembership = {
  id: 'mem-1',
  role: 'Owner' as const,
  joinedAt: '2026-01-01T00:00:00.000Z',
  organization: {
    id: 'org-1',
    name: 'Acme Studio',
    description: 'Team org',
    workspaceType: 'ORGANIZATION' as const,
    ownerId: 'u1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
};

describe('CentralSettingsPage', () => {
  beforeEach(() => {
    useOrganizationStore.getState().reset();
    useAuthStore.setState({
      user: { id: 'u1', name: 'Rahul', email: 'rahul@example.com', platformRole: 'USER' },
      accessToken: 'tok-1',
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders both Personal Settings and Organization Settings grids', () => {
    useOrganizationStore.setState({
      personalWorkspace: {
        id: 'ws-p1',
        name: 'My Space',
        description: 'Private area',
        workspaceType: 'PERSONAL',
        ownerId: 'u1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      memberships: [
        {
          id: 'mem-1',
          role: 'Owner' as const,
          joinedAt: '2026-01-01T00:00:00.000Z',
          organization: {
            id: 'org-1',
            name: 'Acme Studio',
            description: 'Team org',
            workspaceType: 'ORGANIZATION',
            ownerId: 'u1',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      ],
      selectedOrganizationId: 'org-1',
      loading: false,
      fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
    });

    render(
      <MemoryRouter>
        <CentralSettingsPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('region', { name: 'Personal settings' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Organization settings' })).toBeTruthy();
    expect(screen.getByDisplayValue('My Space')).toBeTruthy();
    expect(screen.getByDisplayValue('Acme Studio')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Notifications & DND/i })).toBeTruthy();
  });

  it('saves the personal workspace and owner organization updates', async () => {
    const updateOrganization = vi.fn().mockResolvedValue(undefined);
    useOrganizationStore.setState({
      personalWorkspace,
      memberships: [orgMembership],
      selectedOrganizationId: 'org-1',
      loading: false,
      fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
      updateOrganization,
    });

    render(
      <MemoryRouter>
        <CentralSettingsPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByDisplayValue('My Space'), {
      target: { value: 'My Private Space' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save personal settings' }));

    await waitFor(() => {
      expect(updateOrganization).toHaveBeenCalledWith('ws-p1', {
        name: 'My Private Space',
        description: 'Private area',
      });
    });
    expect(await screen.findByText('Personal settings saved.')).toBeTruthy();

    fireEvent.change(screen.getByDisplayValue('Acme Studio'), {
      target: { value: 'Acme Studio HQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save organization settings' }));

    await waitFor(() => {
      expect(updateOrganization).toHaveBeenCalledWith('org-1', {
        name: 'Acme Studio HQ',
        description: 'Team org',
      });
    });
    expect(await screen.findByText('Organization settings saved.')).toBeTruthy();
  });

  it('shows read-only organization settings for members and switches organization context', () => {
    const setSelectedOrganizationId = vi.fn();
    useOrganizationStore.setState({
      personalWorkspace,
      memberships: [
        { ...orgMembership, role: 'Member' as const },
        {
          ...orgMembership,
          id: 'mem-2',
          role: 'Owner' as const,
          organization: { ...orgMembership.organization, id: 'org-2', name: 'Second Studio' },
        },
      ],
      selectedOrganizationId: 'org-1',
      loading: false,
      fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
      setSelectedOrganizationId,
    });

    render(
      <MemoryRouter>
        <CentralSettingsPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('Only the organization Owner can edit organization name or description.'),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Save organization settings' }),
    ).toBeNull();
    expect(screen.queryByDisplayValue('Acme Studio')).toBeNull();

    fireEvent.change(screen.getByRole('combobox', { name: 'Select organization settings' }), {
      target: { value: 'org-2' },
    });
    expect(setSelectedOrganizationId).toHaveBeenCalledWith('org-2');
  });

  it('disables save buttons for short names and renders store errors', () => {
    useOrganizationStore.setState({
      personalWorkspace,
      memberships: [orgMembership],
      selectedOrganizationId: 'org-1',
      loading: false,
      error: 'Failed to update organization',
      fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
      updateOrganization: vi.fn(),
    });

    render(
      <MemoryRouter>
        <CentralSettingsPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Failed to update organization')).toBeTruthy();

    fireEvent.change(screen.getByDisplayValue('My Space'), { target: { value: 'A' } });
    expect(
      (screen.getByRole('button', { name: 'Save personal settings' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    fireEvent.change(screen.getByDisplayValue('Acme Studio'), { target: { value: 'A' } });
    expect(
      (screen.getByRole('button', { name: 'Save organization settings' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
