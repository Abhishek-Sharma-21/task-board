import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastContainer } from '../components/ui/ToastContainer';
import { toast, useToastStore } from './toast.store';

describe('Toast store & ToastContainer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useToastStore.getState().clearToasts();
  });

  afterEach(() => {
    cleanup();
    useToastStore.getState().clearToasts();
    vi.useRealTimers();
  });

  it('renders success and error toasts, supports manual dismiss and auto-dismiss', () => {
    render(<ToastContainer />);

    act(() => {
      toast.success('Task created', 'Write toast tests', 3000);
      toast.error('Could not move task', 'Permission denied', 5000);
    });

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Task created')).toBeTruthy();
    expect(screen.getByText('Permission denied')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss notification' })[0]);
    expect(screen.queryByText('Task created')).toBeNull();
    expect(screen.getByText('Could not move task')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText('Could not move task')).toBeNull();
  });

  it('caps simultaneous visible toasts to 4', () => {
    render(<ToastContainer />);

    act(() => {
      for (let i = 1; i <= 6; i++) {
        toast.info(`Toast ${i}`);
      }
    });

    expect(screen.queryByText('Toast 1')).toBeNull();
    expect(screen.queryByText('Toast 2')).toBeNull();
    expect(screen.getByText('Toast 3')).toBeTruthy();
    expect(screen.getByText('Toast 6')).toBeTruthy();
  });
});
