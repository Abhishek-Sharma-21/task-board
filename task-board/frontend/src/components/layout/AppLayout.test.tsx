import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../features/auth/store/auth.store';
import { useOrganizationStore } from '../../features/organizations/store/organization.store';
import { AppLayout } from './AppLayout';

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}</span>;
}

describe('AppLayout mobile navigation', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, accessToken: null });
    useOrganizationStore.setState({
      personalWorkspace: null,
      memberships: [],
      selectedOrganizationId: null,
      loading: false,
      fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens and dismisses the mobile navigation drawer', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <LocationProbe />
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<div>Dashboard content</div>} />
            <Route path="/ai" element={<div>AI content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const sidebar = screen.getByRole('complementary', {
      name: 'Main navigation',
    });
    const menuButton = screen.getByRole('button', {
      name: 'Open navigation menu',
    });

    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(sidebar.className).toContain('is-mobile-open');

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation overlay' }));
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(sidebar.className).not.toContain('is-mobile-open');

    fireEvent.click(menuButton);
    fireEvent.click(screen.getByRole('link', { name: 'AI Assistant' }));

    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/ai');
      expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    });
    expect(sidebar.className).not.toContain('is-mobile-open');
  });
});
