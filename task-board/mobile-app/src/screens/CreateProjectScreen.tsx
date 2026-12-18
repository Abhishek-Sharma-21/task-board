import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, Folder, Plus } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  AvatarCircle,
  getProjectStatusDot,
  InputField,
  PrimaryButton,
  ScreenHeader,
} from '../components/Common';
import { useDraftMembersStore } from '../store/draftMembers';
import { useWorkspaceStore } from '../store/workspace.store';
import { RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';
import type { ProjectStatus } from '../types/models';

type Props = NativeStackScreenProps<AppStackParamList, 'CreateProject'>;

const STATUS_OPTIONS: ProjectStatus[] = ['Planning', 'Active', 'On Hold', 'Completed'];

export function CreateProjectScreen({ navigation }: Props) {
  const { createProject } = useWorkspaceStore();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { selectedMembers, clearSelectedMembers } = useDraftMembersStore();

  const [name, setName] = useState('');
  const [status, setStatus] = useState<ProjectStatus | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      clearSelectedMembers();
    };
  }, [clearSelectedMembers]);

  const handleCreate = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createProject({
        name: name.trim(),
        status: status || 'Active',
        description: description.trim() || undefined,
        memberIds: selectedMembers.map((m) => m.id),
      });
      if (created) {
        clearSelectedMembers();
        navigation.goBack();
      } else {
        setError('Could not create project. Check your workspace permissions.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader title="Create Project" onBack={() => navigation.goBack()} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.iconCenter}>
            <View style={styles.folderTile}>
              <Folder size={30} color={colors.primary} fill={colors.primary} />
            </View>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <InputField
            placeholder="Project Name"
            autoCapitalize="sentences"
            value={name}
            onChangeText={setName}
            editable={!submitting}
            containerStyle={{ marginTop: 18 }}
          />

          <TouchableOpacity
            activeOpacity={0.8}
            disabled={submitting}
            style={styles.selectBox}
            onPress={() => setDropdownOpen((o) => !o)}
          >
            <View style={styles.selectLeft}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: status ? getProjectStatusDot(status) : colors.warning },
                ]}
              />
              <Text style={[styles.selectText, !status && { color: colors.textSecondary }]}>
                {status || 'Select Status'}
              </Text>
            </View>
            <ChevronDown size={18} color={colors.textSecondary} />
          </TouchableOpacity>

          {dropdownOpen ? (
            <View style={styles.dropdownCard}>
              {STATUS_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={styles.dropdownRow}
                  onPress={() => {
                    setStatus(opt);
                    setDropdownOpen(false);
                  }}
                >
                  <View style={[styles.statusDot, { backgroundColor: getProjectStatusDot(opt) }]} />
                  <Text style={styles.dropdownText}>{opt}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <View style={styles.descBox}>
            <TextInput
              placeholder="Project Description (optional)"
              placeholderTextColor="#9AA0B5"
              multiline
              editable={!submitting}
              value={description}
              onChangeText={setDescription}
              style={styles.descInput}
            />
          </View>

          <View style={styles.membersHeader}>
            <Text style={styles.membersLabel}>Members (Optional)</Text>
            <TouchableOpacity
              disabled={submitting}
              style={styles.addMemberLinkRow}
              onPress={() =>
                navigation.navigate('AddMember', {
                  existingMemberIds: selectedMembers.map((m) => m.id),
                })
              }
            >
              <Plus size={15} color={colors.primary} />
              <Text style={styles.addMemberLink}>Add Members</Text>
            </TouchableOpacity>
          </View>

          {selectedMembers.length > 0 ? (
            <View style={styles.chipsWrap}>
              {selectedMembers.map((m) => (
                <View key={m.id} style={styles.memberChip}>
                  <AvatarCircle name={m.name} seed={m.id} size={22} />
                  <Text style={styles.memberChipName}>{m.name}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.footerBar}>
          <PrimaryButton
            label="Create Project"
            loading={submitting}
            onPress={handleCreate}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  scrollBody: {
    paddingHorizontal: 18,
    paddingBottom: 100,
  },
  iconCenter: {
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  folderTile: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: c.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    marginTop: 10,
    backgroundColor: c.dangerSoft,
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  errorText: {
    color: c.danger,
    fontSize: 13,
  },
  selectBox: {
    marginTop: 14,
    height: 50,
    borderRadius: RADIUS.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  selectText: {
    fontSize: 15,
    color: c.text,
    fontWeight: '500',
  },
  dropdownCard: {
    marginTop: 6,
    backgroundColor: c.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  dropdownText: {
    fontSize: 14,
    color: c.text,
    fontWeight: '500',
  },
  descBox: {
    marginTop: 14,
    backgroundColor: c.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: c.border,
    padding: 14,
    height: 104,
  },
  descInput: {
    flex: 1,
    fontSize: 15,
    color: c.text,
    textAlignVertical: 'top',
  },
  membersHeader: {
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  membersLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: c.text,
  },
  addMemberLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addMemberLink: {
    fontSize: 13,
    fontWeight: '600',
    color: c.textSecondary,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: RADIUS.full,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  memberChipName: {
    fontSize: 12,
    fontWeight: '600',
    color: c.text,
  },
  footerBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
    backgroundColor: c.background,
  },
});
}
