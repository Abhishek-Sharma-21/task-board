import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Pencil, Send, Trash2, X } from 'lucide-react-native';
import { AvatarCircle, formatRelativeTime } from './Common';
import { ChatSkeleton } from './Skeleton';
import type { useProjectChat } from '../hooks/useProjectChat';
import { useAuthStore } from '../store/auth.store';
import { CARD_SHADOW, RADIUS, type ThemeColors } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import type { ChatMessage } from '../types/models';

const MESSAGE_ACTION_WINDOW_MS = 2 * 60 * 1000;

function isWithinActionWindow(message: ChatMessage): boolean {
  const createdAt = Date.parse(message.createdAt);
  return !Number.isNaN(createdAt) && Date.now() - createdAt <= MESSAGE_ACTION_WINDOW_MS;
}

export function ProjectChatSection({
  chat,
}: {
  chat: ReturnType<typeof useProjectChat>;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const user = useAuthStore((s) => s.user);
  const {
    messages,
    loading,
    sending,
    connected,
    configured,
    error,
    sendMessage,
    editMessage,
    deleteMessage,
  } = chat;
  const [text, setText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<ChatMessage | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const cancelEdit = () => {
    setEditingId(null);
    setText('');
  };

  const startEdit = (message: ChatMessage) => {
    setActionTarget(null);
    setEditingId(message.id);
    setText(message.body);
  };

  const handleDelete = (message: ChatMessage) => {
    setActionTarget(null);
    const withinWindow = isWithinActionWindow(message);
    const description = withinWindow
      ? 'This message will be removed for everyone.'
      : 'This message will be replaced with “This message was deleted”.';
    const doDelete = async () => {
      setDeleting(true);
      const ok = await deleteMessage(message.id);
      setDeleting(false);
      if (ok && editingId === message.id) cancelEdit();
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete this message?\n${description}`)) void doDelete();
    } else {
      Alert.alert('Delete message', description, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void doDelete() },
      ]);
    }
  };

  const handleSend = async () => {
    if (!text.trim()) return;
    if (editingId) {
      setSavingEdit(true);
      const ok = await editMessage(editingId, text);
      setSavingEdit(false);
      if (ok) cancelEdit();
      return;
    }
    const ok = await sendMessage(text);
    if (ok) setText('');
  };

  const canSend = Boolean(text.trim()) && !sending && !savingEdit && !deleting;
  const actionCanEdit = actionTarget ? isWithinActionWindow(actionTarget) : false;

  return (
    <View style={styles.wrap}>
      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusDot,
            { backgroundColor: connected ? colors.success : colors.textMuted },
          ]}
        />
        <Text style={styles.statusText}>
          {connected
            ? 'Live'
            : configured === false
              ? 'Offline · messages still sync on reopen'
              : 'Connecting…'}
        </Text>
      </View>

      {loading ? <ChatSkeleton count={4} withChrome={false} /> : null}

      {!loading && messages.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No messages yet. Start the conversation.</Text>
        </View>
      ) : null}

      <View style={styles.messages}>
        {messages.map((message) => {
          const own = message.sender.id === user?.id;
          const isDeleted = Boolean(message.deletedAt);
          return (
            <View
              key={message.id}
              style={[styles.messageRow, own && styles.messageRowOwn]}
            >
              {!own ? (
                <AvatarCircle
                  name={message.sender.name}
                  seed={message.sender.id}
                  size={30}
                />
              ) : null}
              <TouchableOpacity
                accessibilityRole={own ? 'button' : undefined}
                accessibilityLabel={
                  own ? `Your message: ${message.body}. Long press for message options.` : undefined
                }
                accessibilityHint={own ? 'Long press to edit or delete this message' : undefined}
                activeOpacity={own && !isDeleted ? 0.85 : 1}
                disabled={!own || isDeleted}
                onLongPress={() => {
                  if (own && !isDeleted) setActionTarget(message);
                }}
                style={[
                  styles.bubble,
                  isDeleted
                    ? styles.bubbleDeleted
                    : own
                      ? styles.bubbleOwn
                      : styles.bubbleOther,
                ]}
              >
                {!own ? (
                  <Text style={styles.senderName}>{message.sender.name}</Text>
                ) : null}
                {isDeleted ? (
                  <Text style={styles.deletedText}>This message was deleted</Text>
                ) : (
                  <Text style={[styles.body, own && styles.bodyOwn]}>{message.body}</Text>
                )}
                <Text style={[styles.time, own && !isDeleted && styles.timeOwn]}>
                  {formatRelativeTime(message.createdAt)}
                  {message.editedAt && !isDeleted ? ' · edited' : ''}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {editingId ? (
        <View style={styles.editingBar}>
          <Text style={styles.editingText}>Editing message</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Cancel message edit"
            onPress={cancelEdit}
            disabled={savingEdit}
            hitSlop={8}
          >
            <X size={17} color={colors.primary} />
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.composer}>
        <TextInput
          value={text}
          onChangeText={setText}
          accessibilityLabel={editingId ? 'Edit project chat message' : 'Message this project'}
          placeholder={editingId ? 'Edit message...' : 'Message this project...'}
          placeholderTextColor={colors.textMuted}
          multiline
          editable={!sending && !savingEdit}
          style={styles.input}
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={editingId ? 'Save edited message' : 'Send message'}
          activeOpacity={0.85}
          onPress={() => void handleSend()}
          disabled={!canSend}
          style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
        >
          {sending || savingEdit ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : editingId ? (
            <Check size={18} color="#FFFFFF" />
          ) : (
            <Send size={18} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={actionTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActionTarget(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.sheetBackdrop}
          onPress={() => setActionTarget(null)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.sheet}
            onPress={() => undefined}
          >
            <Text style={styles.sheetTitle}>Message options</Text>
            {actionCanEdit ? (
              <TouchableOpacity
                style={styles.sheetBtn}
                disabled={deleting}
                onPress={() => {
                  if (actionTarget) startEdit(actionTarget);
                }}
              >
                <Pencil size={18} color={colors.text} />
                <Text style={styles.sheetBtnText}>Edit message</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={styles.sheetBtn}
              disabled={deleting}
              onPress={() => {
                if (actionTarget) handleDelete(actionTarget);
              }}
            >
              {deleting ? (
                <ActivityIndicator size="small" color={colors.danger} />
              ) : (
                <Trash2 size={18} color={colors.danger} />
              )}
              <Text style={[styles.sheetBtnText, styles.sheetBtnDanger]}>Delete message</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sheetBtn}
              disabled={deleting}
              onPress={() => setActionTarget(null)}
            >
              <X size={18} color={colors.textSecondary} />
              <Text style={styles.sheetBtnTextMuted}>Cancel</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    wrap: {
      marginTop: 14,
      flex: 1,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 10,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    statusText: {
      fontSize: 12,
      fontWeight: '600',
      color: c.textSecondary,
    },
    messages: {
      gap: 10,
    },
    messageRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
    },
    messageRowOwn: {
      justifyContent: 'flex-end',
    },
    bubble: {
      maxWidth: '82%',
      borderRadius: RADIUS.lg,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    bubbleOther: {
      backgroundColor: c.surface,
      borderTopLeftRadius: 4,
      ...CARD_SHADOW,
    },
    bubbleOwn: {
      backgroundColor: c.primary,
      borderTopRightRadius: 4,
    },
    bubbleDeleted: {
      backgroundColor: c.surfaceMuted,
      borderTopLeftRadius: 4,
      borderWidth: 1,
      borderColor: c.border,
    },
    deletedText: {
      fontSize: 14,
      fontStyle: 'italic',
      color: c.textMuted,
    },
    senderName: {
      fontSize: 11,
      fontWeight: '700',
      color: c.primary,
      marginBottom: 3,
    },
    body: {
      fontSize: 14,
      lineHeight: 19,
      color: c.text,
    },
    bodyOwn: {
      color: '#FFFFFF',
    },
    time: {
      marginTop: 4,
      fontSize: 10,
      color: c.textMuted,
      alignSelf: 'flex-end',
    },
    timeOwn: {
      color: 'rgba(255,255,255,0.75)',
    },
    errorText: {
      marginTop: 10,
      fontSize: 12,
      color: c.danger,
    },
    emptyCard: {
      flex: 1,
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      padding: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyText: {
      fontSize: 13,
      color: c.textSecondary,
      textAlign: 'center',
    },
    composer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      marginTop: 'auto',
      backgroundColor: c.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: c.border,
      padding: 6,
      paddingLeft: 12,
      ...CARD_SHADOW,
    },
    input: {
      flex: 1,
      maxHeight: 96,
      minHeight: 36,
      paddingTop: 8,
      paddingBottom: 8,
      fontSize: 14,
      color: c.text,
    },
    sendBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sendBtnDisabled: {
      opacity: 0.45,
    },
    editingBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
      marginBottom: -4,
      paddingHorizontal: 4,
    },
    editingText: {
      fontSize: 12,
      fontWeight: '700',
      color: c.primary,
    },
    sheetBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 28,
    },
    sheetTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: c.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 6,
    },
    sheetBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 14,
    },
    sheetBtnText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.text,
    },
    sheetBtnDanger: {
      color: c.danger,
    },
    sheetBtnTextMuted: {
      fontSize: 15,
      fontWeight: '600',
      color: c.textSecondary,
    },
  });
}
