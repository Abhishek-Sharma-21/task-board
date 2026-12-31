import { useState } from 'react';
import { Check, Pencil, Tag, Trash2, X } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import type { TaskLabel } from '../types/task.types';
import { COLOR_SWATCHES } from './task-ui.utils';

interface ManageLabelsModalProps {
  open: boolean;
  onClose: () => void;
  labels: TaskLabel[];
  creating: boolean;
  canCreate?: boolean;
  onCreateLabel: (input: { name: string; color: string }) => Promise<void>;
  onUpdateLabel?: (labelId: string, input: { name?: string; color?: string }) => Promise<void>;
  onDeleteLabel?: (labelId: string) => Promise<void>;
}

/** Modal to browse, create, edit, and delete project task labels. */
export function ManageLabelsModal({
  open,
  onClose,
  labels,
  creating,
  canCreate = true,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: ManageLabelsModalProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(COLOR_SWATCHES[0]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    await onCreateLabel({ name: trimmed, color });
    setName('');
  };

  const startEdit = (label: TaskLabel) => {
    setEditingId(label.id);
    setEditName(label.name);
    setEditColor(label.color);
  };

  const saveEdit = async (labelId: string) => {
    if (!onUpdateLabel || !editName.trim()) return;
    await onUpdateLabel(labelId, { name: editName.trim(), color: editColor });
    setEditingId(null);
  };

  return (
    <Modal open={open} title="Manage project labels" onClose={onClose} maxWidth={520}>
      <div style={{ display: 'grid', gap: 18 }}>
        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#6C7090',
              marginBottom: 8,
              textTransform: 'uppercase',
              letterSpacing: '.04em',
            }}
          >
            Existing labels ({labels.length})
          </div>
          {labels.length === 0 ? (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 10,
                border: '1px dashed #DCD7EE',
                color: '#6C7090',
                fontSize: 13,
              }}
            >
              No labels yet.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {labels.map((label) =>
                editingId === label.id ? (
                  <div
                    key={label.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 8px',
                      borderRadius: 10,
                      border: '1px solid #5E4AE8',
                      background: '#F7F6FE',
                    }}
                  >
                    <input
                      type="color"
                      value={editColor}
                      onChange={(e) => setEditColor(e.target.value)}
                      style={{ width: 28, height: 28, padding: 0, border: 0, background: 'none' }}
                    />
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={50}
                      style={{
                        flex: 1,
                        border: '1px solid #DCD7EE',
                        borderRadius: 6,
                        padding: '5px 8px',
                        fontSize: 13,
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Save label"
                      onClick={() => void saveEdit(label.id)}
                      style={{ border: 0, background: '#5E4AE8', color: '#fff', borderRadius: 6, padding: 5, display: 'inline-flex' }}
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel label edit"
                      onClick={() => setEditingId(null)}
                      style={{ border: 0, background: 'none', color: '#6C7090', padding: 5, display: 'inline-flex' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div
                    key={label.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 10,
                      border: '1px solid #E6E2F5',
                      background: '#fff',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: `${label.color}1F`,
                        color: label.color,
                        border: `1px solid ${label.color}40`,
                      }}
                    >
                      <Tag size={12} />
                      {label.name}
                    </span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {onUpdateLabel && (
                        <button
                          type="button"
                          aria-label={`Edit label ${label.name}`}
                          onClick={() => startEdit(label)}
                          style={{ border: 0, background: 'none', color: '#6C7090', padding: 4, display: 'inline-flex' }}
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                      {onDeleteLabel && (
                        <button
                          type="button"
                          aria-label={`Delete label ${label.name}`}
                          onClick={() => void onDeleteLabel(label.id)}
                          style={{ border: 0, background: 'none', color: '#B91C1C', padding: 4, display: 'inline-flex' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ),
              )}
            </div>
          )}
        </div>

        {canCreate && (
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14, borderTop: '1px solid #E6E2F5', paddingTop: 16 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="new-label-name">New label name</label>
            <input
              id="new-label-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bug, Backend, High Impact"
              required
              minLength={1}
              maxLength={50}
            />
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#4A4E6C' }}>Color</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  onClick={() => setColor(swatch)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 999,
                    background: swatch,
                    border: color === swatch ? '3px solid #181A2C' : '2px solid #fff',
                    boxShadow: '0 0 0 1px #DCD7EE',
                  }}
                />
              ))}
              <input
                type="color"
                aria-label="Custom label color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                style={{ width: 32, height: 32, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={onClose}>
              Done
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={creating || !name.trim()}
              style={{ opacity: creating || !name.trim() ? 0.65 : 1 }}
            >
              {creating ? 'Adding…' : '+ Add Label'}
            </button>
          </div>
        </form>
        )}
      </div>
    </Modal>
  );
}
