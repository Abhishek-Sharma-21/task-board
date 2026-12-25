import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Briefcase,
  Folder,
  Globe,
  MoreVertical,
  Plus,
  Search,
  Smartphone,
  X,
} from 'lucide-react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ProjectListSkeleton } from '../components/Skeleton';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { InputField, OfflineStatusBanner } from '../components/Common';
import type { AppStackParamList } from '../navigation/types';
import type { ProjectItem } from '../types/models';

type FilterTab = 'All' | 'Active' | 'Archived';

const ICON_PRESETS = [
  { bg: '#EEEDFB', color: '#4F46E5', kind: 'folder' },
  { bg: '#EBF2FF', color: '#2563EB', kind: 'phone' },
  { bg: '#E7F8EE', color: '#059669', kind: 'globe' },
  { bg: '#EEF2F6', color: '#475569', kind: 'briefcase' },
] as const;

function ProjectIcon({ index }: { index: number }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const preset = ICON_PRESETS[index % ICON_PRESETS.length];
  return (
    <View style={[styles.iconBox, { backgroundColor: preset.bg }]}>
      {preset.kind === 'folder' ? (
        <Folder size={22} color={preset.color} fill={preset.color} />
      ) : preset.kind === 'phone' ? (
        <Smartphone size={22} color={preset.color} />
      ) : preset.kind === 'globe' ? (
        <Globe size={22} color={preset.color} />
      ) : (
        <Briefcase size={22} color={preset.color} />
      )}
    </View>
  );
}

export function ProjectsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const {
    projects,
    tasks,
    loading,
    refreshing,
    error,
    online,
    pendingTaskEdits,
    loadAll,
    revalidateIfStale,
    updateOrganization,
    deleteOrganization,
    organizations,
  } = useWorkspaceStore();

  useFocusEffect(
    useCallback(() => {
      void revalidateIfStale();
    }, [revalidateIfStale]),
  );

  const [filter, setFilter] = useState<FilterTab>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [projectMenuOpen, setProjectMenuOpen] = useState<string | null>(null);
  const [orgMenuOpen, setOrgMenuOpen] = useState<string | null>(null);
  const [deletingOrgId, setDeletingOrgId] = useState<string | null>(null);
  const [orgEditOrg, setOrgEditOrg] = useState<{ id: string; name: string; description?: string } | null>(null);
  const [orgEditName, setOrgEditName] = useState('');
  const [orgEditDesc, setOrgEditDesc] = useState('');
  const [savingOrgEdit, setSavingOrgEdit] = useState(false);

  const taskCountsByProject = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of tasks) {
      map[t.projectId] = (map[t.projectId] || 0) + 1;
    }
    return map;
  }, [tasks]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === 'Archived' && !p.archivedAt && p.status !== 'Completed' && p.status !== 'Cancelled') {
        return false;
      }
      if (filter === 'Active' && (p.archivedAt || p.status === 'Cancelled')) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [projects, filter, query]);

  const renderProjectRow = ({ item, index }: { item: ProjectItem & { taskCount?: number }; index: number }) => {
    const count = taskCountsByProject[item.id] ?? item.taskCount ?? 0;
    const statusLabel = item.archivedAt ? 'Archived' : item.status || 'Active';

    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Open project ${item.name}`}
        activeOpacity={0.82}
        style={styles.projectCard}
        onPress={() => navigation.navigate('ProjectDetails', { projectId: item.id })}
      >
        <ProjectIcon index={index} />

        <View style={{ flex: 1 }}>
          <Text style={styles.projectTitle} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.projectSub}>
            {count} {count === 1 ? 'task' : 'tasks'} • {statusLabel}
          </Text>
        </View>

        <OfflineStatusBanner online={online} pendingTaskEdits={pendingTaskEdits} />

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`More options for ${item.name}`}
          onPress={(e) => {
            e.stopPropagation();
            setProjectMenuOpen(item.id);
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MoreVertical size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <>
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Projects</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={searchOpen ? 'Close project search' : 'Search projects'}
              onPress={() => setSearchOpen((prev) => !prev)}
              style={styles.searchToggle}
            >
              {searchOpen ? (
                <X size={20} color={colors.text} />
              ) : (
                <Search size={21} color={colors.text} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Create project"
              onPress={() => navigation.navigate('CreateProject')}
              style={styles.addSquareBtn}
            >
              <Plus size={19} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {searchOpen ? (
        <View style={styles.searchBarWrap}>
          <Search size={17} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search projects..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            autoFocus
          />
        </View>
      ) : null}

      <View style={styles.filterRow}>
        {(['All', 'Active', 'Archived'] as FilterTab[]).map((tab) => {
          const active = filter === tab;
          return (
            <TouchableOpacity
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${tab} projects`}
              onPress={() => setFilter(tab)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {tab}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading && projects.length === 0 ? (
        <View style={{ flex: 1 }}>
          <ProjectListSkeleton count={5} />
        </View>
      ) : (
      <FlatList
        data={filteredProjects}
        keyExtractor={(item) => item.id}
        renderItem={renderProjectRow}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadAll(true)} />
        }
        ListHeaderComponent={
          error ? (
            <View style={styles.errorCard} accessibilityRole="alert">
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Retry loading projects"
                onPress={() => void loadAll(true)}
              >
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {query.trim() || filter !== 'All' ? 'No matching projects' : 'No projects found'}
            </Text>
            <Text style={styles.emptySub}>
              {query.trim() || filter !== 'All'
                ? 'Try another search or filter.'
                : 'Tap the + button in the top right to create your first project.'}
            </Text>
          </View>
        }
      />
      )}
    </SafeAreaView>

    {/* Project Edit/Delete Menu */}
    {projectMenuOpen ? (
      <Pressable style={styles.menuBackdrop} onPress={() => setProjectMenuOpen(null)}>
        <Pressable style={styles.menuCard} onPress={() => {}}>
          {filteredProjects.find((p) => p.id === projectMenuOpen) ? (
            <>
              <Text style={styles.menuTitle}>Project</Text>
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  const p = filteredProjects.find((x) => x.id === projectMenuOpen);
                  setProjectMenuOpen(null);
                  if (p) navigation.navigate('ProjectDetails', { projectId: p.id });
                }}
              >
                <Text style={styles.menuItemText}>Open Project</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  const p = filteredProjects.find((x) => x.id === projectMenuOpen);
                  setProjectMenuOpen(null);
                  // Navigate to ProjectDetails where the edit modal is available
                  if (p) navigation.navigate('ProjectDetails', { projectId: p.id });
                }}
              >
                <Text style={styles.menuItemText}>Edit Details</Text>
              </TouchableOpacity>
            </>
          ) : null}
        </Pressable>
      </Pressable>
    ) : null}

    {/* Organization Edit/Delete Menu */}
    {orgMenuOpen ? (
      <Pressable style={styles.menuBackdrop} onPress={() => setOrgMenuOpen(null)}>
        <Pressable style={styles.menuCard} onPress={() => {}}>
          {organizations.find((o) => o.organization.id === orgMenuOpen) ? (
            <>
              <Text style={styles.menuTitle}>Organization</Text>
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  setOrgMenuOpen(null);
                  navigation.navigate('AddOrganizationMember', {
                    organizationId: orgMenuOpen!,
                  });
                }}
              >
                <Text style={styles.menuItemText}>Manage Members</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  const org = organizations.find((o) => o.organization.id === orgMenuOpen);
                  if (!org) return;
                  setOrgMenuOpen(null);
                  setOrgEditOrg({
                    id: org.organization.id,
                    name: org.organization.name,
                    description: org.organization.description ?? undefined,
                  });
                }}
              >
                <Text style={styles.menuItemText}>Edit Details</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.menuItem, styles.menuItemDanger]}
                onPress={() => {
                  setOrgMenuOpen(null);
                  setDeletingOrgId(orgMenuOpen!);
                }}
              >
                <Text style={styles.menuItemText}>Delete Organization</Text>
              </TouchableOpacity>
            </>
          ) : null}
        </Pressable>
      </Pressable>
    ) : null}

    {/* Delete Organization Confirmation */}
    {deletingOrgId ? (
      <Pressable style={styles.menuBackdrop} onPress={() => setDeletingOrgId(null)}>
        <Pressable style={styles.menuCard} onPress={() => {}}>
          <Text style={styles.menuTitle}>Delete Organization</Text>
          <Text style={styles.menuItemText}>
            Are you sure you want to delete this organization? This cannot be undone.
          </Text>
          <View style={styles.menuActions}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => setDeletingOrgId(null)}
            >
              <Text style={styles.menuItemText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemDanger]}
              onPress={async () => {
                const ok = await deleteOrganization(deletingOrgId!);
                setDeletingOrgId(null);
                if (ok) {
                  Alert.alert('Deleted', 'Organization has been deleted.');
                }
              }}
            >
              <Text style={styles.menuItemText}>Delete</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    ) : null}

    {/* Organization Edit Dialog */}
    {orgEditOrg ? (
      <Pressable style={styles.menuBackdrop} onPress={() => setOrgEditOrg(null)}>
        <Pressable style={styles.menuCard} onPress={() => {}}>
          <Text style={styles.menuTitle}>Edit Organization</Text>
          <InputField
            value={orgEditName}
            onChangeText={setOrgEditName}
            placeholder="Organization name"
            containerStyle={{ marginTop: 10 }}
            editable={!savingOrgEdit}
          />
          <InputField
            value={orgEditDesc}
            onChangeText={setOrgEditDesc}
            placeholder="Description"
            containerStyle={{ marginTop: 10 }}
            editable={!savingOrgEdit}
          />
          <View style={styles.menuActions}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => setOrgEditOrg(null)}
              disabled={savingOrgEdit}
            >
              <Text style={styles.menuItemText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemDanger]}
              onPress={async () => {
                if (!orgEditOrg) return;
                setSavingOrgEdit(true);
                try {
                  const ok = await updateOrganization({
                    organizationId: orgEditOrg.id,
                    name: orgEditName.trim() || orgEditOrg.name,
                    description: orgEditDesc.trim() || undefined,
                  });
                  setOrgEditOrg(null);
                  if (ok) {
                    Alert.alert('Updated', 'Organization has been updated.');
                  }
                } finally {
                  setSavingOrgEdit(false);
                }
              }}
              disabled={savingOrgEdit}
            >
              <Text style={styles.menuItemText}>Save</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    ) : null}
    </>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.background,
    },
    header: {
      height: 56,
      paddingHorizontal: 18,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      color: c.text,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    searchToggle: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addSquareBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
      ...CARD_SHADOW,
    },
    searchBarWrap: {
      marginHorizontal: 18,
      marginBottom: 10,
      height: 44,
      borderRadius: RADIUS.md,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: c.text,
    },
    filterRow: {
      flexDirection: 'row',
      paddingHorizontal: 18,
      gap: 10,
      marginBottom: 14,
    },
    filterPill: {
      paddingHorizontal: 16,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
    },
    filterPillActive: {
      backgroundColor: c.primarySoft,
      borderColor: c.primarySoft,
    },
    filterText: {
      fontSize: 13,
      fontWeight: '600',
      color: c.textSecondary,
    },
    filterTextActive: {
      color: c.text,
      fontWeight: '700',
    },
    listContent: {
      paddingHorizontal: 18,
      paddingBottom: 24,
      gap: 12,
    },
    errorCard: {
      padding: 14,
      borderRadius: RADIUS.md,
      backgroundColor: c.dangerSoft,
      gap: 8,
      marginBottom: 8,
    },
    errorText: {
      color: c.danger,
      fontSize: 13,
    },
    retryText: {
      color: c.primary,
      fontWeight: '700',
      fontSize: 13,
    },
    projectCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 14,
      gap: 14,
      ...CARD_SHADOW,
    },
    iconBox: {
      width: 48,
      height: 48,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    projectTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: c.text,
    },
    projectSub: {
      marginTop: 4,
      fontSize: 12,
      color: c.textSecondary,
      fontWeight: '500',
    },
    emptyCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 24,
      alignItems: 'center',
      marginTop: 10,
      ...CARD_SHADOW,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: c.text,
    },
    emptySub: {
      marginTop: 6,
      fontSize: 13,
      color: c.textSecondary,
      textAlign: 'center',
    },
    menuBackdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'center',
      alignItems: 'center',
    },
    menuCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 16,
      width: '85%',
      maxWidth: 320,
      ...CARD_SHADOW,
    },
    menuTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: c.text,
      marginBottom: 12,
    },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: RADIUS.md,
      backgroundColor: c.background,
    },
    menuItemDanger: {
      backgroundColor: '#FEE2E2',
    },
    menuItemText: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: c.text,
    },
    menuActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 8,
      marginTop: 12,
    },
  });
}
