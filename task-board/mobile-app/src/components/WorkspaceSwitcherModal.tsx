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
import { Building2, Check, ChevronDown, ChevronUp, Plus, User, X } from 'lucide-react-native';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { useWorkspaceStore } from '../store/workspace.store';
import { InputField, PrimaryButton } from './Common';
import { WorkspaceListSkeleton } from './Skeleton';

/** Live keyboard height so the bottom sheet card can sit fully above it.
 *  (KeyboardAvoidingView inside a transparent Modal is unreliable on
 *  Android, so the card is lifted with explicit padding instead.) */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) =>
      setHeight(e.endCoordinates.height),
    );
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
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
  const [submitting, setSubmitting] = useState(false);
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();

  function closeCreate() {
    setCreatingOrg(false);
    setOrgName('');
    setCreateError(null);
  }

  async function handleCreateOrganization() {
    if (orgName.trim().length < 2) {
      setCreateError('Enter a name with at least 2 characters');
      return;
    }
    setCreateError(null);
    setSubmitting(true);
    const created = await createOrganization({ name: orgName });
    setSubmitting(false);
    if (created) {
      onClose();
    } else {
      setCreateError(useWorkspaceStore.getState().error ?? 'Could not create organization');
    }
  }

  return (
    <Pressable style={styles.backdrop} onPress={onClose}>
      {/* Top bar matching Screen 13 */}
      <Pressable style={styles.topSheetBar} onPress={() => {}}>
        <Text style={styles.topSheetTitle}>Workspace Switcher</Text>
        <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <X size={20} color={colors.text} />
        </TouchableOpacity>
      </Pressable>

      <View
        style={[
          styles.sheetContainer,
          keyboardHeight > 0 ? { paddingBottom: keyboardHeight + 12 } : null,
        ]}
        pointerEvents="box-none"
      >
        <Pressable style={styles.sheetCard} onPress={() => {}}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: '80%' }}
          >
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Select Workspace</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={{ gap: 10 }}>
            {loading && !personalWorkspace && organizations.length === 0 ? (
              <WorkspaceListSkeleton count={3} />
            ) : null}
            {!loading && personalWorkspace ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setOrgDropdownOpen(false);
                  void selectWorkspace(personalWorkspace.id).then(onClose);
                }}
                style={[
                  styles.wsOption,
                  activeWorkspaceId === personalWorkspace.id && styles.wsOptionSelected,
                ]}
              >
                <View style={styles.wsIconBox}>
                  <User size={19} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.wsLabel}>Personal</Text>
                  <Text style={styles.wsSub}>Your personal workspace</Text>
                </View>
                {activeWorkspaceId === personalWorkspace.id ? (
                  <View style={styles.checkCircle}>
                    <Check size={13} color="#FFFFFF" strokeWidth={3} />
                  </View>
                ) : null}
              </TouchableOpacity>
            ) : null}

            {!loading && organizations.length > 0 ? (
              <>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setOrgDropdownOpen((open) => !open)}
                  style={[
                    styles.wsOption,
                    organizations.some((m) => m.organization.id === activeWorkspaceId) && styles.wsOptionSelected,
                  ]}
                >
                  <View style={styles.wsIconBox}>
                    <Building2 size={19} color={colors.textSecondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.wsLabel}>Organization</Text>
                    <Text style={styles.wsSub} numberOfLines={1}>
                      {organizations.find((m) => m.organization.id === activeWorkspaceId)?.organization.name ?? 'Select an organization'}
                    </Text>
                  </View>
                  {organizations.some((m) => m.organization.id === activeWorkspaceId) ? (
                    <View style={styles.checkCircle}>
                      <Check size={13} color="#FFFFFF" strokeWidth={3} />
                    </View>
                  ) : null}
                  {orgDropdownOpen ? (
                    <ChevronUp size={18} color={colors.textMuted} />
                  ) : (
                    <ChevronDown size={18} color={colors.textMuted} />
                  )}
                </TouchableOpacity>

                {orgDropdownOpen ? (
                  <View style={styles.dropdown}>
                    <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                      {organizations.map((membership) => {
                        const org = membership.organization;
                        const isSelected = activeWorkspaceId === org.id;
                        return (
                          <TouchableOpacity
                            key={org.id}
                            activeOpacity={0.85}
                            onPress={() => {
                              setOrgDropdownOpen(false);
                              void selectWorkspace(org.id).then(onClose);
                            }}
                            style={[
                              styles.dropdownItem,
                              isSelected && styles.dropdownItemSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dropdownItemText,
                                isSelected && styles.dropdownItemTextSelected,
                              ]}
                              numberOfLines={1}
                            >
                              {org.name}
                            </Text>
                            {isSelected ? (
                              <Check size={15} color={colors.primary} strokeWidth={3} />
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}
              </>
            ) : null}

              {!creatingOrg ? (
              <>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    setCreatingOrg(true);
                    setOrgDropdownOpen(false);
                  }}
                  style={styles.wsOption}
                >
                  <View style={styles.wsIconBox}>
                    <Building2 size={19} color={colors.textSecondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.wsLabel}>Create organization</Text>
                    <Text style={styles.wsSub}>
                      {organizations.length === 0
                        ? 'Create a workspace for your team'
                        : 'Add another organization'}
                    </Text>
                  </View>
                  <Plus size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </>
            ) : null}
          </View>

          {creatingOrg ? (
            <View style={{ marginTop: 14, gap: 10 }}>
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
                <TouchableOpacity onPress={closeCreate} style={styles.cancelBtn}>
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
          ) : null}
          </ScrollView>
        </Pressable>
      </View>
    </Pressable>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'space-between',
    },
    topSheetBar: {
      backgroundColor: c.surface,
      paddingTop: 52,
      paddingBottom: 16,
      paddingHorizontal: 20,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: 1,
      borderBottomColor: c.borderSoft,
    },
    topSheetTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: c.text,
    },
    sheetContainer: {
      flex: 1,
      justifyContent: 'flex-end',
      padding: 16,
      paddingBottom: 28,
    },
    sheetCard: {
      backgroundColor: c.surface,
      borderRadius: 24,
      padding: 20,
      ...CARD_SHADOW,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    sheetTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: c.text,
    },
    wsOption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    wsOptionSelected: {
      borderColor: '#A5B4FC',
      backgroundColor: c.surfaceLavender,
    },
    wsIconBox: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    wsLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: c.text,
    },
    wsSub: {
      fontSize: 12,
      color: c.textMuted,
      marginTop: 2,
    },
    checkCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    errorText: {
      fontSize: 12,
      color: c.danger,
    },
    createActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    cancelBtn: {
      height: 52,
      paddingHorizontal: 18,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: c.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.textSecondary,
    },
    dropdown: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: RADIUS.lg,
      backgroundColor: c.surface,
      overflow: 'hidden',
    },
    dropdownItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSoft,
    },
    dropdownItemSelected: {
      backgroundColor: c.surfaceLavender,
    },
    dropdownItemText: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: c.text,
    },
    dropdownItemTextSelected: {
      color: c.primary,
    },
  });
}
