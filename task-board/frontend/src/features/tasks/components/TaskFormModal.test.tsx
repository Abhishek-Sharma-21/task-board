import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardColumn } from '../../boards/types/board.types';
import { TaskFormModal } from './TaskFormModal';

describe('TaskFormModal estimate days & date calculation', () => {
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
  ];

  afterEach(() => {
    cleanup();
  });

  it('auto-calculates Estimate (days) from Start & Due dates and submits estimateMinutes', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <TaskFormModal
        open
        onClose={vi.fn()}
        columns={columns}
        labels={[]}
        members={[]}
        creating={false}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Plan sprint' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-04-01' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-04-04' } });

    const estimateInput = screen.getByLabelText('Estimate (days)') as HTMLInputElement;
    expect(estimateInput.value).toBe('3');
    expect(screen.getByText(/Auto-calculated from start and due dates \(3 days\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Plan sprint',
          startDate: '2026-04-01',
          dueDate: '2026-04-04',
          estimateMinutes: 4320,
        }),
      );
    });
  });

  it('handles missing Due date safely and allows manual Estimate (days) entry', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <TaskFormModal
        open
        onClose={vi.fn()}
        columns={columns}
        labels={[]}
        members={[]}
        creating={false}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Open-ended research' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-04-01' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-04-03' } });

    const estimateInput = screen.getByLabelText('Estimate (days)') as HTMLInputElement;
    expect(estimateInput.value).toBe('2');

    // Clearing the due date clears stale auto-calculated estimate and displays guidance
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '' } });
    expect(estimateInput.value).toBe('');
    expect(screen.getByText(/No due date — enter Estimate \(days\) manually/i)).toBeTruthy();

    // User enters manual days estimate even without a due date
    fireEvent.change(estimateInput, { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Task' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Open-ended research',
          startDate: '2026-04-01',
          dueDate: undefined,
          estimateMinutes: 3600,
        }),
      );
    });
  });

  it('blocks submit when Due date is earlier than Start date', () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <TaskFormModal
        open
        onClose={vi.fn()}
        columns={columns}
        labels={[]}
        members={[]}
        creating={false}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Invalid range' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-04-10' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-04-05' } });

    expect(screen.getByText('Due date cannot be earlier than start date.')).toBeTruthy();
    const submitBtn = screen.getByRole('button', { name: 'Create Task' }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
