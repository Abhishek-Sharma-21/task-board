import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../features/auth/store/auth.store';
import { useOrganizationStore } from '../../features/organizations/store/organization.store';
import { Sidebar } from './Sidebar';

describe('Sidebar two-area + Management navigation', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: 'u1', name: 'Rahul', email: 'rahul@example.com', platformRole: 'USER' },
      accessToken: 'tok-1',
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows disabled Organization links, active Invitations, active Personal links, and central Management links when user has 0 organizations', () => {
    useOrganizationStore.setState({
      personalWorkspace: {
        id: 'ws-personal',
        name: 'My Space',
        description: null,
        workspaceType: 'PERSONAL',
        ownerId: 'u1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      memberships: [],
      selectedOrganizationId: null,
      loading: false,
      fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
    });

    render(
      <MemoryRouter initialEntries={['/my-space']}>
        <Sidebar />
      </MemoryRouter>,
    );

    const organizationMenu = screen.getByRole('button', { name: 'Organization' });
    const personalMenu = screen.getByRole('button', { name: 'Personal' });
    const managementMenu = screen.getByRole('button', { name: 'Management' });
    expect(organizationMenu.getAttribute('aria-expanded')).toBe('false');
    expect(personalMenu.getAttribute('aria-expanded')).toBe('false');
    expect(managementMenu.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(organizationMenu);
    fireEvent.click(personalMenu);
    fireEvent.click(managementMenu);

    const overviewBtn = screen.getByRole('button', { name: 'Overview' });
    const projectsBtn = screen.getByRole('button', { name: 'Projects' });
    const tasksBtn = screen.getByRole('button', { name: 'My Tasks' });
    const calendarBtn = screen.getByRole('button', { name: 'Calendar' });
    const membersBtn = screen.getByRole('button', { name: 'Members' });
    const invitationsBtn = screen.getByRole('button', { name: 'Invitations' });
    const createOrgBtn = screen.getByRole('button', { name: 'Create organization' });

    expect((overviewBtn as HTMLButtonElement).disabled).toBe(true);
    expect((projectsBtn as HTMLButtonElement).disabled).toBe(true);
    expect((tasksBtn as HTMLButtonElement).disabled).toBe(true);
    expect((calendarBtn as HTMLButtonElement).disabled).toBe(true);
    expect((membersBtn as HTMLButtonElement).disabled).toBe(true);
    expect((invitationsBtn as HTMLButtonElement).disabled).toBe(true);
    expect((createOrgBtn as HTMLButtonElement).disabled).toBe(false);

    expect(screen.getByRole('link', { name: 'Overall Dashboard' }).getAttribute('href')).toBe(
      '/dashboard',
    );
    expect(screen.getByRole('link', { name: 'AI Assistant' }).getAttribute('href')).toBe('/ai');
    expect(screen.getByRole('link', { name: /My Space/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Personal Projects' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Shared with me' })).toBeTruthy();

    // Central Management section
    expect(screen.getByText('Management')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Notifications' }).getAttribute('href')).toBe(
      '/settings/notifications',
    );
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });

  it('switches active organization and renders centralized Management links alongside team navigation', () => {
    useOrganizationStore.setState({
      personalWorkspace: {
        id: 'ws-personal',
        name: 'My Space',
        description: null,
        workspaceType: 'PERSONAL',
        ownerId: 'u1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      memberships: [
        {
          id: 'mem-1',
          role: 'Member',
          joinedAt: '2026-01-01T00:00:00.000Z',
          organization: {
            id: 'org-1',
            name: 'ABC Company',
            description: null,
            workspaceType: 'ORGANIZATION',
            ownerId: 'owner-1',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
        {
          id: 'mem-2',
          role: 'Admin',
          joinedAt: '2026-01-02T00:00:00.000Z',
          organization: {
            id: 'org-2',
            name: 'Design Guild',
            description: null,
            workspaceType: 'ORGANIZATION',
            ownerId: 'owner-2',
            createdAt: '2026-01-02T00:00:00.000Z',
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
        },
      ],
      selectedOrganizationId: 'org-1',
      loading: false,
      fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
    });

    render(
      <MemoryRouter initialEntries={['/board']}>
        <Sidebar />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Organization' }));
    fireEvent.click(screen.getByRole('button', { name: 'Management' }));

    expect(screen.getByRole('link', { name: 'Overview' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Notifications' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Active organization'), {
      target: { value: 'org-2' },
    });

    expect(useOrganizationStore.getState().selectedOrganizationId).toBe('org-2');
  });
});
