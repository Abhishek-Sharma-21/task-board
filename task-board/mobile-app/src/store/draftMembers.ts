import { create } from 'zustand';

export interface CandidateMember {
  id: string;
  name: string;
  email: string;
}

interface DraftMembersState {
  selectedMembers: CandidateMember[];
  setSelectedMembers: (members: CandidateMember[]) => void;
  clearSelectedMembers: () => void;
}

export const useDraftMembersStore = create<DraftMembersState>((set) => ({
  selectedMembers: [],
  setSelectedMembers: (selectedMembers) => set({ selectedMembers }),
  clearSelectedMembers: () => set({ selectedMembers: [] }),
}));
