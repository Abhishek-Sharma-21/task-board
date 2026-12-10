import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

describe('Modal', () => {
  it('portals dialog directly under document.body above sticky containers', () => {
    const onClose = vi.fn();
    const { container } = render(
      <aside className="side" style={{ position: 'sticky', overflowY: 'auto' }}>
        <Modal open title="Create organization" onClose={onClose}>
          <div>Modal body</div>
        </Modal>
      </aside>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Create organization' });
    expect(dialog.parentElement).toBe(document.body);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(dialog.style.zIndex).toBe('1200');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
