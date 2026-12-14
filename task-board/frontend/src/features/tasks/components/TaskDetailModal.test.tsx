import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardColumn } from '../../boards/types/board.types';
import type { ProjectMember } from '../../projects/types/project.types';
import { useTaskStore } from '../store/tasks.store';
import type { Task, TaskLabel } from '../types/task.types';
import { TaskDetailModal } from './TaskDetailModal';

describe('TaskDetailModal deferred save', () => {
  const columns: BoardColumn[] = [
    {
      id: 'col-1',
      boardId: 'board-1',
      name: 'To Do',
      type: 'TODO',
      color: '#808080',
      position: 0,
      workLimit: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'col-2',
      boardId: 'board-1',
      name: 'In Progress',
      type: 'IN_PROGRESS',
      color: '#3B82F6',
      position: 1,
      workLimit: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const members: ProjectMember[] = [
    {
      id: 'pm-1',
      projectId: 'proj-1',
      userId: 'user-1',
      role: 'Manager',
      joinedAt: '2026-01-01T00:00:00.000Z',
      user: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
    },
    {
      id: 'pm-2',
      projectId: 'proj-1',
      userId: 'user-2',
      role: 'Member',
      joinedAt: '2026-01-01T00:00:00.000Z',
      user: { id: 'user-2', name: 'Bob', email: 'bob@example.com' },
    },
  ];

  const labels: TaskLabel[] = [
    {
      id: 'lbl-1',
      name: 'Frontend',
      color: '#4F46E5',
    },
    {
      id: 'lbl-2',
      name: 'Bug',
      color: '#DC2626',
    },
  ];

  const task: Task = {
    id: 'task-1',
    projectId: 'proj-1',
    boardId: 'board-1',
    boardColumnId: 'col-1',
    parentTaskId: null,
    title: 'Implement auth',
    description: 'Initial notes',
    priority: 'Medium',
    startDate: null,
    dueDate: null,
    position: 0,
    estimateMinutes: 30,
    completedAt: null,
    createdById: 'user-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    assignees: [{ id: 'user-1', name: 'Alice', email: 'alice@example.com' }],
    labels: [labels[0]],
    dependencies: [],
    subtasks: [],
  };

  const blockerTask: Task = {
    ...task,
    id: 'task-2',
    title: 'Setup database',
    assignees: [],
    labels: [],
  };

  let updateTaskSpy: ReturnType<typeof vi.fn>;
  let moveTaskSpy: ReturnType<typeof vi.fn>;
  let assignTaskSpy: ReturnType<typeof vi.fn>;
  let unassignTaskSpy: ReturnType<typeof vi.fn>;
  let assignLabelsSpy: ReturnType<typeof vi.fn>;
  let unassignLabelSpy: ReturnType<typeof vi.fn>;
  let createLabelSpy: ReturnType<typeof vi.fn>;
  let addDependencySpy: ReturnType<typeof vi.fn>;
  let removeDependencySpy: ReturnType<typeof vi.fn>;
  let createTaskSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    updateTaskSpy = vi.fn().mockResolvedValue(task);
    moveTaskSpy = vi.fn().mockResolvedValue(task);
    assignTaskSpy = vi.fn().mockResolvedValue(task);
    unassignTaskSpy = vi.fn().mockResolvedValue(task);
    assignLabelsSpy = vi.fn().mockResolvedValue(task);
    unassignLabelSpy = vi.fn().mockResolvedValue(task);
    createLabelSpy = vi.fn().mockResolvedValue({
      id: 'lbl-new',
      projectId: 'proj-1',
      name: 'Urgent UI',
      color: '#4F46E5',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    addDependencySpy = vi.fn().mockResolvedValue(task);
    removeDependencySpy = vi.fn().mockResolvedValue(task);
    createTaskSpy = vi.fn().mockResolvedValue(task);

    useTaskStore.setState({
      updateTask: updateTaskSpy,
      moveTask: moveTaskSpy,
      assignTask: assignTaskSpy,
      unassignTask: unassignTaskSpy,
      assignLabels: assignLabelsSpy,
      unassignLabel: unassignLabelSpy,
      createLabel: createLabelSpy,
      addDependency: addDependencySpy,
      removeDependency: removeDependencySpy,
      createTask: createTaskSpy,
      updating: false,
      deleting: false,
      creating: false,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('does not call mutation APIs when assigning members, toggling labels, or staging dependencies/subtasks until Save changes is clicked', async () => {
    render(
      <TaskDetailModal
        task={task}
        onClose={vi.fn()}
        projectId="proj-1"
        boardId="board-1"
        columns={columns}
        allTasks={[task, blockerTask]}
        labels={labels}
        members={members}
      />,
    );

    // Stage assignee add & remove
    fireEvent.change(screen.getByLabelText('Add assignee'), { target: { value: 'user-2' } });
    fireEvent.click(screen.getByLabelText('Unassign Alice'));

    // Stage label toggle + new label creation
    fireEvent.click(screen.getByRole('button', { name: '✓ Frontend' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bug' }));
    fireEvent.change(screen.getByPlaceholderText('Create & attach a label...'), {
      target: { value: 'Urgent UI' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));

    // Stage dependency & subtask
    fireEvent.change(screen.getByLabelText('Select blocking task'), { target: { value: 'task-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    fireEvent.change(screen.getByPlaceholderText('Add a subtask...'), {
      target: { value: 'Write tests' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    // Edit title & column
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Implement auth flow' },
    });
    fireEvent.change(screen.getByLabelText('Column'), { target: { value: 'col-2' } });

    // None of the mutation APIs should have been called yet
    expect(updateTaskSpy).not.toHaveBeenCalled();
    expect(moveTaskSpy).not.toHaveBeenCalled();
    expect(assignTaskSpy).not.toHaveBeenCalled();
    expect(unassignTaskSpy).not.toHaveBeenCalled();
    expect(assignLabelsSpy).not.toHaveBeenCalled();
    expect(unassignLabelSpy).not.toHaveBeenCalled();
    expect(createLabelSpy).not.toHaveBeenCalled();
    expect(addDependencySpy).not.toHaveBeenCalled();
    expect(createTaskSpy).not.toHaveBeenCalled();

    // Now click Save changes
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.getByText('Saved')).toBeTruthy();
    });

    expect(moveTaskSpy).toHaveBeenCalledWith('proj-1', 'board-1', 'task-1', {
      boardColumnId: 'col-2',
    });
    expect(updateTaskSpy).toHaveBeenCalledWith(
      'proj-1',
      'board-1',
      'task-1',
      expect.objectContaining({ title: 'Implement auth flow' }),
    );
    expect(assignTaskSpy).toHaveBeenCalledWith('proj-1', 'board-1', 'task-1', {
      assignees: [{ userId: 'user-2' }],
    });
    expect(unassignTaskSpy).toHaveBeenCalledWith('proj-1', 'board-1', 'task-1', 'user-1');
    expect(createLabelSpy).toHaveBeenCalledWith('proj-1', 'board-1', {
      name: 'Urgent UI',
      color: '#4F46E5',
    });
    expect(assignLabelsSpy).toHaveBeenCalledWith('proj-1', 'board-1', 'task-1', {
      labelIds: ['lbl-2', 'lbl-new'],
    });
    expect(unassignLabelSpy).toHaveBeenCalledWith('proj-1', 'board-1', 'task-1', 'lbl-1');
    expect(addDependencySpy).toHaveBeenCalledWith('proj-1', 'board-1', 'task-1', {
      dependsOnTaskId: 'task-2',
    });
    expect(createTaskSpy).toHaveBeenCalledWith('proj-1', 'board-1', {
      title: 'Write tests',
      boardColumnId: 'col-2',
      parentTaskId: 'task-1',
      priority: 'Medium',
    });
  });

  it('discards staged edits when Close is clicked without hitting save APIs', () => {
    const onClose = vi.fn();
    render(
      <TaskDetailModal
        task={task}
        onClose={onClose}
        projectId="proj-1"
        boardId="board-1"
        columns={columns}
        allTasks={[task, blockerTask]}
        labels={labels}
        members={members}
      />,
    );

    fireEvent.change(screen.getByLabelText('Add assignee'), { target: { value: 'user-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bug' }));
    fireEvent.click(screen.getByText('Close'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(assignTaskSpy).not.toHaveBeenCalled();
    expect(assignLabelsSpy).not.toHaveBeenCalled();
    expect(updateTaskSpy).not.toHaveBeenCalled();
  });
});
