import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import type { ProjectMember } from '../../projects/types/project.types';
import { useTaskStore } from '../store/tasks.store';
import type { Task } from '../types/task.types';
import { getAvatarColor, getInitials } from './task-ui.utils';

interface AssignTaskModalProps {
  task: Task | null;
  onClose: () => void;
  projectId: string;
  boardId: string;
  members: ProjectMember[];
}

/** Checkbox-based member assignment modal for quickly assigning or unassigning people on a task. */
export function AssignTaskModal({
  task,
  onClose,
  projectId,
  boardId,
  members,
}: AssignTaskModalProps) {
  const { assignTask, unassignTask, updating } = useTaskStore();
  const [search, setSearch] = useState('');

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.user.name.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q),
    );
  }, [members, search]);

  if (!task) return null;

  const assignedIds = new Set(task.assignees.map((a) => a.id));

  const toggleMember = async (userId: string) => {
    if (assignedIds.has(userId)) {
      await unassignTask(projectId, boardId, task.id, userId);
    } else {
      await assignTask(projectId, boardId, task.id, {
        assignees: [{ userId }],
      });
    }
  };

  return (
    <Modal
      open={Boolean(task)}
      title={`Assign "${task.title}"`}
      onClose={onClose}
      maxWidth={460}
    >
      <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ position: 'relative' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#6A6E85',
            }}
          />
          <input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team members..."
            style={{
              width: '100%',
              padding: '8px 10px 8px 32px',
              borderRadius: 10,
              border: '1px solid #DDDBD3',
              fontSize: 13,
            }}
          />
        </div>

        {members.length === 0 ? (
          <div className="empty" style={{ padding: 20, textAlign: 'center' }}>
            No project members found. Add members to this project in the Members tab first.
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="muted" style={{ padding: 12, textAlign: 'center' }}>
            No members match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
            {filteredMembers.map((member) => {
              const checked = assignedIds.has(member.userId);
              return (
                <button
                  key={member.userId}
                  type="button"
                  disabled={updating}
                  onClick={() => void toggleMember(member.userId)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border: checked ? '1px solid #4F46E5' : '1px solid #E7E5DF',
                    background: checked ? '#F7F6FE' : '#fff',
                    textAlign: 'left',
                    width: '100%',
                    opacity: updating ? 0.7 : 1,
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: getAvatarColor(member.userId),
                      color: '#fff',
                      fontSize: 11,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getInitials(member.user.name)}
                  </span>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: '#1B1D2A',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {member.user.name}
                    </div>
                    <div
                      className="muted"
                      style={{
                        fontSize: 11,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {member.user.email}
                    </div>
                  </div>

                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      border: checked ? '0' : '1px solid #D1D5DB',
                      background: checked ? '#4F46E5' : '#fff',
                      color: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {checked && <Check size={13} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-primary" onClick={onClose} style={{ minHeight: 38 }}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
