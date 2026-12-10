import { useEffect, useState } from 'react';
import { useOrganizationStore } from '../store/organization.store';
import { Modal } from '../../../components/ui/Modal';
import { SidebarNavSkeleton } from '../../../components/ui/Skeleton';
import { useNavigate } from 'react-router-dom';

export function OrganizationSidebarSection() {
  const navigate = useNavigate();
  const {
    memberships,
    selectedOrganizationId,
    loading,
    creating,
    error,
    fetchOrganizations,
    createOrganization,
    setSelectedOrganizationId,
    clearError,
  } = useOrganizationStore();

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');

  useEffect(() => {
    void fetchOrganizations({ limit: 100, sortBy: 'createdAt', sortOrder: 'DESC' });
  }, [fetchOrganizations]);

  function openCreate() {
    clearError();
    setNewName('');
    setNewDescription('');
    setShowCreate(true);
  }

  function closeCreate() {
    if (creating) return;
    setShowCreate(false);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    clearError();
    const created = await createOrganization({ name, description: newDescription.trim() || undefined });
    if (created) {
      setNewName('');
      setNewDescription('');
      setShowCreate(false);
    }
  }

  return (
    <>
      <div className="sec">Organizations</div>
      {loading && <SidebarNavSkeleton count={3} />}
      {!loading && memberships.length === 0 && (
        <div className="nav" style={{ color: '#6A6E85', cursor: 'default' }}>No organizations yet</div>
      )}
      {memberships.map((m) => {
        const org = m.organization;
        const active = selectedOrganizationId === org.id;
        return (
          <button
            key={org.id}
            className="nav"
            style={active ? { background: '#E8E7F6', color: '#3B36C4' } : undefined}
            onClick={() => {
              setSelectedOrganizationId(org.id);
              navigate(`/organizations/${org.id}`);
            }}
            title={org.description ?? org.name}
          >
            <span className="dot" style={{ background: active ? '#4F46E5' : '#A8A5D6' }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{org.name}</span>
            <b>{m.role === 'Owner' ? 'Own' : m.role}</b>
          </button>
        );
      })}
      <button className="nav" style={{ color: '#3B36C4' }} onClick={openCreate}>
        + New organization
      </button>

      <Modal open={showCreate} title="Create organization" onClose={closeCreate}>
        <form onSubmit={handleCreate} style={{ display: 'grid', gap: 14 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Name</span>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Organization name"
              required
              minLength={2}
              maxLength={100}
              autoFocus
              style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#1B1D2A' }}>Description</span>
            <textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Description (optional)"
              maxLength={500}
              rows={3}
              style={{ border: '1px solid #DDDBD3', borderRadius: 10, padding: '10px 12px', fontSize: 14, resize: 'vertical' }}
            />
          </label>
          {error && <div style={{ color: '#B91C1C', fontSize: 13 }}>{error}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={closeCreate} disabled={creating} style={{ minHeight: 38, padding: '0 14px', opacity: creating ? 0.7 : 1 }}>
              Cancel
            </button>
            <button className="btn-primary" type="submit" disabled={creating} style={{ minHeight: 38, padding: '0 14px', opacity: creating ? 0.7 : 1 }}>
              {creating ? 'Creating...' : 'Create organization'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
