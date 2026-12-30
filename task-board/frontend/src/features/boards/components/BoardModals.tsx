import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Star } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import type { BoardWithColumns } from '../types/board.types';

interface BoardFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialName?: string;
  initialDescription?: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: { name: string; description?: string }) => Promise<void>;
}

/** Modal for creating a new board or editing an existing board's name and description. */
export function BoardFormModal({
  open,
  mode,
  initialName = '',
  initialDescription = '',
  submitting,
  onClose,
  onSubmit,
}: BoardFormModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setDescription(initialDescription);
  }, [open, initialName, initialDescription]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSubmit({
      name: name.trim(),
      description: description.trim() || undefined,
    });
  };

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Create new board' : 'Edit board'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="board-name">Board name</label>
          <input
            id="board-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sprint 14, Product Roadmap"
            required
            minLength={3}
            maxLength={150}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="board-description">Description (optional)</label>
          <textarea
            id="board-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Describe what this board tracks..."
            style={{ resize: 'vertical' }}
          />
        </div>

        {mode === 'create' && (
          <div className="muted">
            Board will use the standard workflow columns: To Do, In Progress, Review, Done.
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting || name.trim().length < 3}
            style={{ opacity: submitting || name.trim().length < 3 ? 0.65 : 1 }}
          >
            {submitting
              ? mode === 'create'
                ? 'Creating…'
                : 'Saving…'
              : mode === 'create'
                ? 'Create Board'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface ManageBoardsModalProps {
  open: boolean;
  boards: BoardWithColumns[];
  currentBoardId?: string;
  updating: boolean;
  onClose: () => void;
  onSelectBoard: (board: BoardWithColumns) => void;
  onSetDefault: (boardId: string) => Promise<void>;
  onReorderBoards: (boardIds: string[]) => Promise<void>;
}

/** Modal to reorder project boards, jump to any board, or set the project default board. */
export function ManageBoardsModal({
  open,
  boards,
  currentBoardId,
  updating,
  onClose,
  onSelectBoard,
  onSetDefault,
  onReorderBoards,
}: ManageBoardsModalProps) {
  const moveBoard = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= boards.length) return;
    const next = [...boards];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await onReorderBoards(next.map((b) => b.id));
  };

  return (
    <Modal open={open} title="Manage project boards" onClose={onClose} maxWidth={540}>
      <div style={{ display: 'grid', gap: 12 }}>
        {boards.map((b, idx) => (
          <div
            key={b.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 14,
              border: b.id === currentBoardId ? '1.5px solid #5E4AE8' : '1px solid #E6E2F5',
              background: b.id === currentBoardId ? 'linear-gradient(135deg, #F7F5FF 0%, #EFEAFF 100%)' : '#fff',
              boxShadow: b.id === currentBoardId ? '0 4px 12px rgba(88, 67, 230, 0.1)' : 'none',
            }}
          >
            <button
              type="button"
              onClick={() => {
                onSelectBoard(b);
                onClose();
              }}
              style={{
                border: 0,
                background: 'none',
                textAlign: 'left',
                flex: 1,
                minWidth: 0,
                padding: 0,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 14, color: '#181A2C', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {b.name}
                </span>
                {b.isDefault && (
                  <span className="pill" style={{ background: '#EEEBFF', color: '#4D38D6' }}>
                    Default
                  </span>
                )}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                {b.columns.length} workflow columns
              </div>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {!b.isDefault && (
                <button
                  type="button"
                  title="Set as default board"
                  disabled={updating}
                  onClick={() => void onSetDefault(b.id)}
                  className="btn-ghost"
                  style={{ minHeight: 30, padding: '0 8px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Star size={12} /> Default
                </button>
              )}
              <button
                type="button"
                aria-label={`Move ${b.name} up`}
                disabled={updating || idx === 0}
                onClick={() => void moveBoard(idx, -1)}
                className="btn-ghost"
                style={{ minHeight: 30, padding: '0 7px', opacity: idx === 0 ? 0.4 : 1 }}
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                aria-label={`Move ${b.name} down`}
                disabled={updating || idx === boards.length - 1}
                onClick={() => void moveBoard(idx, 1)}
                className="btn-ghost"
                style={{ minHeight: 30, padding: '0 7px', opacity: idx === boards.length - 1 ? 0.4 : 1 }}
              >
                <ArrowDown size={13} />
              </button>
            </div>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

/** Confirmation dialog for destructive actions like deleting a board. */
export function ConfirmDeleteModal({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  deleting,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  return (
    <Modal open={open} title={title} onClose={onClose}>
      <div style={{ display: 'grid', gap: 18 }}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#4A4E6C' }}>
          {description}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={deleting}>
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void onConfirm()}
            style={{
              minHeight: 42,
              padding: '0 18px',
              borderRadius: 12,
              border: 0,
              background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
              boxShadow: '0 6px 16px rgba(220, 38, 38, 0.28)',
              color: '#fff',
              fontWeight: 600,
              fontSize: 14,
              opacity: deleting ? 0.65 : 1,
            }}
          >
            {deleting ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
