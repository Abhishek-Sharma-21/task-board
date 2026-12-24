import React, { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Building2, Check, Plus, User, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { useWorkspaceStore } from '../store/workspace.store';
import { InputField, PrimaryButton } from './Common';
import { WorkspaceListSkeleton } from './Skeleton';

function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => setHeight(event.endCoordinates.height));
    const hideSub = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  return height;
}

export function WorkspaceSwitcherModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? <WorkspaceSwitcherSheet onClose={onClose} /> : null}
    </Modal>
  );
}

function WorkspaceSwitcherSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    personalWorkspace,
    organizations,
    activeWorkspaceId,
    loading,
    selectWorkspace,
    createOrganization,
  } = useWorkspaceStore();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  async function handleCreateOrganization() {
    if (orgName.trim().length < 2) {
      setCreateError('Enter a name with at least 2 characters');
      return;
    }
    setCreateError(null);
    setSubmitting(true);
    const created = await createOrganization({ name: orgName.trim() });
    setSubmitting(false);
    if (created) {
      onClose();
    } else {
      setCreateError(useWorkspaceStore.getState().error ?? 'Could not create organization');
    }
  }

  function closeCreate() {
    setCreatingOrg(false);
    setOrgName('');
    setCreateError(null);
  }

  const select = (workspaceId: string) => {
    void selectWorkspace(workspaceId).then(onClose);
  };

  return (
    <View style={styles.backdrop}>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={[
        styles.sheetContainer,
        { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 8 : Math.max(12, insets.bottom + 8) },
      ]}>
        <View style={styles.sheetCard}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetTitle}>Switch workspace</Text>
              <Text style={styles.sheetSubtitle}>Choose where you want to work</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close workspace switcher"
              onPress={onClose}
              style={styles.closeButton}
            >
              <X size={19} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.optionsScroll}
            contentContainerStyle={styles.optionsContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {loading && !personalWorkspace && organizations.length === 0 ? (
              <WorkspaceListSkeleton count={3} />
            ) : null}

            {personalWorkspace ? (
              <WorkspaceOption
                title="Personal workspace"
                subtitle="Only you and your invited members"
                selected={activeWorkspaceId === personalWorkspace.id}
                icon={<User size={19} color={colors.primary} />}
                onPress={() => select(personalWorkspace.id)}
                styles={styles}
              />
            ) : null}

            {organizations.length > 0 ? (
              <>
                <Text style={styles.sectionLabel}>ORGANIZATIONS</Text>
                {organizations.map(({ organization }) => (
                  <WorkspaceOption
                    key={organization.id}
                    title={organization.name}
                    subtitle="Organization workspace"
                    selected={activeWorkspaceId === organization.id}
                    icon={<Building2 size={19} color={colors.textSecondary} />}
                    onPress={() => select(organization.id)}
                    styles={styles}
                  />
                ))}
              </>
            ) : null}

            {creatingOrg ? (
              <View style={styles.createCard}>
                <Text style={styles.createTitle}>New organization</Text>
                <InputField
                  value={orgName}
                  onChangeText={setOrgName}
                  placeholder="Organization name"
                  autoCapitalize="words"
                  autoFocus
                  maxLength={100}
                />
                {createError ? <Text style={styles.errorText}>{createError}</Text> : null}
                <View style={styles.createActions}>
                  <TouchableOpacity onPress={closeCreate} style={styles.cancelButton}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <PrimaryButton
                    label="Create organization"
                    loading={submitting}
                    disabled={orgName.trim().length < 2}
                    onPress={() => void handleCreateOrganization()}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setCreatingOrg(true)}
                style={styles.createWorkspaceButton}
              >
                <View style={styles.createIcon}>
                  <Plus size={18} color={colors.primary} />
                </View>
                <Text style={styles.createWorkspaceText}>Create organization</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

function WorkspaceOption({
  title,
  subtitle,
  selected,
  icon,
  onPress,
  styles,
}: {
  title: string;
  subtitle: string;
  selected: boolean;
  icon: React.ReactNode;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected }}
      activeOpacity={0.8}
      onPress={onPress}
      style={[styles.workspaceOption, selected && styles.workspaceOptionSelected]}
    >
      <View style={[styles.workspaceIcon, selected && styles.workspaceIconSelected]}>{icon}</View>
      <View style={styles.workspaceDetails}>
        <Text style={styles.workspaceName} numberOfLines={1}>{title}</Text>
        <Text style={styles.workspaceSubtitle} numberOfLines={1}>{subtitle}</Text>
      </View>
      {selected ? (
        <View style={styles.selectedMark}><Check size={13} color="#FFFFFF" strokeWidth={3} /></View>
      ) : null}
    </TouchableOpacity>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { flex: 1, justifyContent: 'flex-end' },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: c.overlay },
    sheetContainer: { paddingHorizontal: 12, paddingTop: 20 },
    sheetCard: {
      maxHeight: '88%',
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 8,
      borderWidth: 1,
      borderColor: c.borderSoft,
    },
    handle: { width: 36, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: c.border, marginBottom: 14 },
    sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
    sheetTitle: { fontSize: 19, fontWeight: '700', color: c.text },
    sheetSubtitle: { marginTop: 3, fontSize: 12, color: c.textMuted },
    closeButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted },
    optionsScroll: { flexShrink: 1 },
    optionsContent: { gap: 9, paddingBottom: 8 },
    sectionLabel: { marginTop: 10, marginBottom: 1, color: c.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
    workspaceOption: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 11, paddingVertical: 9, borderWidth: 1, borderColor: c.border, borderRadius: 15, backgroundColor: c.surface },
    workspaceOptionSelected: { borderColor: c.primary, backgroundColor: c.surfaceLavender },
    workspaceIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted },
    workspaceIconSelected: { backgroundColor: c.surface },
    workspaceDetails: { flex: 1 },
    workspaceName: { color: c.text, fontSize: 14, fontWeight: '700' },
    workspaceSubtitle: { color: c.textMuted, fontSize: 11, marginTop: 3 },
    selectedMark: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
    createWorkspaceButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, marginTop: 3 },
    createIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: c.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
    createWorkspaceText: { color: c.primary, fontSize: 13, fontWeight: '700' },
    createCard: { gap: 10, padding: 12, borderWidth: 1, borderColor: c.border, borderRadius: 15, marginTop: 5 },
    createTitle: { color: c.text, fontSize: 14, fontWeight: '700' },
    errorText: { color: c.danger, fontSize: 12 },
    createActions: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    cancelButton: { height: 48, paddingHorizontal: 15, borderRadius: RADIUS.md, borderWidth: 1, borderColor: c.border, justifyContent: 'center' },
    cancelText: { color: c.textSecondary, fontSize: 13, fontWeight: '600' },
  });
}
