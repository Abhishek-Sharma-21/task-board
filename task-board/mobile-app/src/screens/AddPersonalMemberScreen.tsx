import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mail, Search, Send, UserPlus } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { projectsApi, workspaceApi } from '../api/endpoints';
import { AvatarCircle, InputField, ScreenHeader } from '../components/Common';
import { MembersListSkeleton } from '../components/Skeleton';
import { runSwr } from '../lib/swr-cache';
import { useAuthStore } from '../store/auth.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList } from '../navigation/types';
import type { TaskMemberSummary } from '../types/models';

type Props = NativeStackScreenProps<AppStackParamList, 'AddPersonalMember'>;

export function AddPersonalMemberScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const currentUser = useAuthStore((s) => s.user);

  const [candidates, setCandidates] = useState<TaskMemberSummary[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSent, setInviteSent] = useState(false);

  // Fetch existing personal collaborators for reference
  useEffect(() => {
    let cancelled = false;
    const cacheKey = `personal-collaborators:${search.trim().toLowerCase()}`;
    runSwr<TaskMemberSummary[]>(
      cacheKey,
      async () => {
        const res = await projectsApi.listPersonalCollaborators(search.trim() || undefined);
        return (res.data ?? []).filter((u) => u.id !== currentUser?.id);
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
  }, [search, currentUser?.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q),
    );
  }, [candidates, search]);

  const handleInvite = useCallback(async () => {
    const email = inviteEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setInviteError('Enter a valid email address');
      return;
    }
    // Check if already a collaborator
    const alreadyMember = candidates.some((c) => c.email.toLowerCase() === email);
    if (alreadyMember) {
      setInviteError('This user is already a collaborator');
      return;
    }
    setInviteError(null);
    setSubmitting(true);
    try {
      await workspaceApi.invitePersonalMember(email);
      setInviteSent(true);
      setInviteEmail('');
      setTimeout(() => setInviteSent(false), 3000);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Failed to send invitation');
    } finally {
      setSubmitting(false);
    }
  }, [inviteEmail, candidates]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader title="Invite to Personal Workspace" onBack={() => navigation.goBack()} />

      {/* Invite by email section */}
      <View style={styles.inviteSection}>
        <Text style={styles.inviteTitle}>Invite by Email</Text>
        <Text style={styles.inviteSub}>
          Send an invitation to join your personal workspace. If they don&apos;t have an account,
          they&apos;ll be prompted to create one.
        </Text>
        <View style={styles.inviteInputWrap}>
          <InputField
            placeholder="Email address"
            keyboardType="email-address"
            autoCapitalize="none"
            value={inviteEmail}
            onChangeText={(t) => {
              setInviteEmail(t);
              if (inviteError) setInviteError(null);
            }}
            editable={!submitting}
            leftIcon={<Mail size={18} color={colors.textMuted} />}
            rightElement={
              inviteSent ? (
                <Text style={styles.sentText}>Invitation sent!</Text>
              ) : (
                <TouchableOpacity
                  disabled={submitting || !inviteEmail.trim()}
                  onPress={handleInvite}
                  style={styles.sendBtn}
                >
                  <Send size={18} color="#FFFFFF" />
                </TouchableOpacity>
              )
            }
          />
        </View>
        {inviteError ? <Text style={styles.inviteError}>{inviteError}</Text> : null}
      </View>

      {/* Existing collaborators list */}
      <View style={styles.listSection}>
        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>Personal Collaborators</Text>
          <InputField
            placeholder="Search collaborators..."
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
            leftIcon={<Search size={17} color={colors.textMuted} />}
          />
        </View>

        {loading && candidates.length === 0 ? (
          <View style={styles.listBody}>
            <MembersListSkeleton count={5} trailing="pill" />
          </View>
        ) : (
          candidates.length === 0 ? (
            <View style={styles.emptyCard}>
              <UserPlus size={32} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No collaborators yet</Text>
              <Text style={styles.emptySub}>
                Invite someone by email above to start collaborating.
              </Text>
            </View>
          ) : (
            <View style={styles.listBody}>
              {filtered.map((member) => (
                <TouchableOpacity
                  key={member.id}
                  activeOpacity={0.8}
                  disabled={submitting}
                  style={styles.userRow}
                >
                  <AvatarCircle name={member.name} seed={member.id} size={42} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.userName}>{member.name}</Text>
                    <Text style={styles.userEmail}>{member.email}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )
        )}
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
    inviteSection: {
      paddingHorizontal: 18,
      marginTop: 6,
      marginBottom: 20,
      paddingBottom: 18,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSoft,
    },
    inviteTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: c.text,
      marginBottom: 4,
    },
    inviteSub: {
      fontSize: 13,
      color: c.textSecondary,
      marginBottom: 12,
      lineHeight: 19,
    },
    inviteInputWrap: {
      position: 'relative',
    },
    sendBtn: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.md,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sentText: {
      fontSize: 13,
      color: c.success,
      fontWeight: '600',
      marginLeft: 8,
    },
    inviteError: {
      marginTop: 8,
      fontSize: 12,
      color: c.danger,
      fontWeight: '500',
    },
    listSection: {
      paddingHorizontal: 18,
      paddingBottom: 20,
    },
    listHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
      gap: 12,
    },
    listTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: c.text,
    },
    searchInput: {
      flex: 1,
      maxWidth: '60%',
    },
    listBody: {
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
    emptyCard: {
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 28,
      alignItems: 'center',
      marginTop: 10,
      ...CARD_SHADOW,
    },
    emptyTitle: {
      marginTop: 10,
      fontSize: 15,
      fontWeight: '700',
      color: c.text,
    },
    emptySub: {
      marginTop: 4,
      fontSize: 13,
      color: c.textSecondary,
      textAlign: 'center',
      paddingHorizontal: 10,
    },
  });
}
