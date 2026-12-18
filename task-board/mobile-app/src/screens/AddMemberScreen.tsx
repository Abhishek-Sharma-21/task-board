import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Search } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { projectsApi, workspaceApi } from '../api/endpoints';
import { AvatarCircle, InputField, PrimaryButton, ScreenHeader } from '../components/Common';
import { MembersListSkeleton } from '../components/Skeleton';
import { runSwr } from '../lib/swr-cache';
import { useAuthStore } from '../store/auth.store';
import { useDraftMembersStore, type CandidateMember } from '../store/draftMembers';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AppStackParamList, 'AddMember'>;

export function AddMemberScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const existingIds = useMemo(
    () => new Set(route.params?.existingMemberIds ?? []),
    [route.params?.existingMemberIds],
  );

  const currentUser = useAuthStore((s) => s.user);
  const { activeWorkspaceId, personalWorkspace } = useWorkspaceStore();
  const { selectedMembers, setSelectedMembers } = useDraftMembersStore();

  const [candidates, setCandidates] = useState<CandidateMember[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    projectId ? [] : selectedMembers.map((m) => m.id),
  );
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // SWR: a previously fetched candidate list (same workspace + search)
    // renders instantly while a deduped background fetch refreshes it.
    const cacheKey = `member-candidates:${activeWorkspaceId ?? 'personal'}:${search.trim().toLowerCase()}`;
    runSwr<CandidateMember[]>(
      cacheKey,
      async () => {
        const isPersonal = personalWorkspace && activeWorkspaceId === personalWorkspace.id;
        let list: CandidateMember[] = [];
        if (isPersonal || !activeWorkspaceId) {
          const res = await projectsApi.listPersonalCollaborators(search.trim() || undefined);
          list = (res.data ?? []).map((u) => ({ id: u.id, name: u.name, email: u.email }));
        } else {
          const res = await workspaceApi.listOrgMembers(activeWorkspaceId);
          list = (res.data ?? []).map((m) => ({
            id: m.userId,
            name: m.name,
            email: m.email,
          }));
        }
        return list.filter((u) => u.id !== currentUser?.id && !existingIds.has(u.id));
      },
      {
        isCancelled: () => cancelled,
        onData: (data) => setCandidates(data),
        onLoadingChange: (value) => setLoading(value),
        onError: () => setCandidates([]),
      },
    );
    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceId, personalWorkspace, search, currentUser?.id, existingIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q),
    );
  }, [candidates, search]);

  const toggleUser = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleConfirm = async () => {
    if (projectId) {
      setSubmitting(true);
      try {
        await Promise.all(
          selectedIds.map((userId) =>
            projectsApi.addMember(projectId, { userId }).catch(() => null),
          ),
        );
        navigation.goBack();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const picked = candidates.filter((c) => selectedIds.includes(c.id));
    setSelectedMembers(picked);
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader title="Add Member" onBack={() => navigation.goBack()} />

      <View style={styles.searchWrap}>
        <InputField
          placeholder="Search by name or email..."
          value={search}
          onChangeText={setSearch}
          editable={!submitting}
          leftIcon={<Search size={18} color={colors.textMuted} />}
        />
      </View>

      {loading && candidates.length === 0 ? (
        <View style={styles.searchWrap}>
          <MembersListSkeleton count={5} trailing="checkbox" />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listBody}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const checked = selectedIds.includes(item.id);
            return (
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={submitting}
                style={styles.userRow}
                onPress={() => toggleUser(item.id)}
              >
                <AvatarCircle name={item.name} seed={item.id} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{item.name}</Text>
                  <Text style={styles.userEmail}>{item.email}</Text>
                </View>
                <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                  {checked ? <Check size={14} color="#FFFFFF" /> : null}
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No matching members available to add.</Text>
            </View>
          }
        />
      )}

      <View style={styles.footerBar}>
        <PrimaryButton
          label={selectedIds.length > 0 ? `Add Member (${selectedIds.length})` : 'Add Member'}
          loading={submitting}
          onPress={handleConfirm}
        />
      </View>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  searchWrap: {
    paddingHorizontal: 18,
    marginTop: 6,
    marginBottom: 10,
  },
  listBody: {
    paddingHorizontal: 18,
    paddingBottom: 92,
    gap: 10,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
    ...CARD_SHADOW,
  },
  userName: {
    fontSize: 15,
    fontWeight: '700',
    color: c.text,
  },
  userEmail: {
    marginTop: 2,
    fontSize: 12,
    color: c.textSecondary,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD2E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  emptyCard: {
    backgroundColor: c.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    alignItems: 'center',
    marginTop: 10,
  },
  emptyText: {
    fontSize: 13,
    color: c.textSecondary,
    textAlign: 'center',
  },
  footerBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
    backgroundColor: c.background,
  },
});
}
