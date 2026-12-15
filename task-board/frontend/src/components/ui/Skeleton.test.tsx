import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AllTasksSkeleton,
  AppShellSkeleton,
  AuthCardSkeleton,
  CalendarSkeleton,
  CardGridSkeleton,
  ChatMessagesSkeleton,
  DashboardSkeleton,
  InvitationsListSkeleton,
  KanbanBoardSkeleton,
  KanbanColumnsSkeleton,
  LandingSkeleton,
  MembersListSkeleton,
  MySpaceSkeleton,
  NotificationsSettingsSkeleton,
  OrgNotificationSettingsSkeleton,
  OrganizationDetailsSkeleton,
  OverallDashboardSkeleton,
  PageSkeleton,
  ProjectDetailsSkeleton,
  ProjectFilesSkeleton,
  ProjectsPageSkeleton,
  SettingsPageSkeleton,
  SidebarNavSkeleton,
  TasksListSkeleton,
  TasksPageSkeleton,
  UnscheduledTasksSkeleton,
  WorkspaceTasksSkeleton,
} from './Skeleton';

describe('Skeleton components', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders accessible busy status regions for primary loading skeletons', () => {
    render(
      <div>
        <AppShellSkeleton />
        <SidebarNavSkeleton count={2} />
        <CardGridSkeleton count={2} label="Loading projects" />
        <MembersListSkeleton count={2} label="Loading members" />
        <InvitationsListSkeleton count={2} />
        <KanbanBoardSkeleton />
        <KanbanColumnsSkeleton columns={4} cardsPerColumn={2} />
        <OrganizationDetailsSkeleton />
        <ProjectDetailsSkeleton />
        <TasksListSkeleton count={3} />
        <DashboardSkeleton />
        <CalendarSkeleton />
        <LandingSkeleton />
        <AuthCardSkeleton />
        <SettingsPageSkeleton variant="central" />
        <SettingsPageSkeleton variant="personal" />
        <ProjectsPageSkeleton />
        <ProjectsPageSkeleton variant="compact" />
        <WorkspaceTasksSkeleton />
        <MySpaceSkeleton />
        <OverallDashboardSkeleton />
        <AllTasksSkeleton />
        <TasksPageSkeleton />
        <NotificationsSettingsSkeleton />
        <OrgNotificationSettingsSkeleton />
        <ChatMessagesSkeleton count={2} />
        <ProjectFilesSkeleton count={2} />
        <UnscheduledTasksSkeleton count={2} />
        <PageSkeleton label="Loading page" />
        <MembersListSkeleton count={2} variant="organization" label="Loading organization members" />
      </div>,
    );

    const statusRegions = screen.getAllByRole('status');
    expect(statusRegions.length).toBeGreaterThanOrEqual(10);
    for (const region of statusRegions) {
      expect(region.getAttribute('aria-busy')).toBe('true');
    }

    expect(screen.getByRole('status', { name: 'Loading workspace' })).toBeTruthy();
    expect(screen.getAllByRole('status', { name: 'Loading boards' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('status', { name: 'Loading organization' })).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Loading project' })).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Loading workspace dashboard' })).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Loading calendar' })).toBeTruthy();
  });
});
