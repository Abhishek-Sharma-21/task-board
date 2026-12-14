import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination';

describe('Pagination', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders page-wise buttons for pageSize 10 and invokes onPageChange', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        page={1}
        totalPages={3}
        total={24}
        pageSize={10}
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText('Showing 1–10 of 24 (Page 1 of 3)')).toBeTruthy();
    expect(screen.getByRole('button', { name: '1' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Previous' }).hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('does not render when totalPages <= 1 unless showWhenSinglePage is enabled', () => {
    const { container, rerender } = render(
      <Pagination page={1} totalPages={1} total={8} pageSize={10} onPageChange={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <Pagination
        page={1}
        totalPages={1}
        total={8}
        pageSize={10}
        showWhenSinglePage
        onPageChange={vi.fn()}
      />,
    );
    expect(screen.getByText('Showing 1–8 of 8 (Page 1 of 1)')).toBeTruthy();
    expect(screen.getByRole('button', { name: '1' }).getAttribute('aria-current')).toBe('page');
  });
});
