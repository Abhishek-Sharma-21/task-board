import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight, Clock3, History, Plus, Trash2, X } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatDueShort, OfflineStatusBanner, ScreenHeader } from '../components/Common';
import { AiRobotMascot } from '../components/Illustrations';
import { aiApi, tasksApi } from '../api/endpoints';
import { ApiError } from '../api/client';
import { useAuthStore } from '../store/auth.store';
import { useWorkspaceStore } from '../store/workspace.store';
import type {
  AiConversationSummary,
  AiMessage,
  AiStaticPromptType,
  AiStaticResponseMetadata,
  AiTaskResult,
} from '../types/models';
import type { AppStackParamList } from '../navigation/types';
import { CARD_SHADOW, COLORS, RADIUS } from '../theme/tokens';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  tasks?: AiTaskResult[];
  createdProject?: {
    projectId: string;
    organizationId: string;
    name: string;
    workspaceType: 'PERSONAL' | 'ORGANIZATION';
  };
  staticResponse?: AiStaticResponseMetadata;
}

const STATIC_PROMPTS: { type: AiStaticPromptType; label: string }[] = [
  { type: 'SHOW_MY_TASKS', label: 'Show my tasks' },
  { type: 'SHOW_MY_PROJECTS', label: 'Show my projects' },
  { type: 'SHOW_TODAYS_TASKS', label: "Show today's tasks" },
  { type: 'SHOW_TASK_SUMMARY', label: 'Show task summary' },
];

function getAssistantErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.status === 403
      ? `Access blocked. ${error.message}`
      : error.message;
  }
  if (
    error instanceof Error &&
    /network|fetch|offline|connection/i.test(error.message)
  ) {
    return 'Connection lost. I could not confirm whether the request completed. Check the project before trying again.';
  }
  return error instanceof Error ? error.message : 'Please try again.';
}

function toAiTask(task: {
  id: string;
  title: string;
  projectName?: string;
  projectId: string;
  boardId: string;
  organizationId?: string;
  organizationName?: string;
  workspaceType?: 'PERSONAL' | 'ORGANIZATION';
  priority: AiTaskResult['priority'];
  columnType?: AiTaskResult['status'];
  dueDate: string | null;
}): AiTaskResult {
  return {
    taskId: task.id,
    taskName: task.title,
    projectName: task.projectName ?? null,
    projectId: task.projectId,
    boardId: task.boardId,
    organizationId: task.organizationId,
    organizationName: task.organizationName,
    workspaceType: task.workspaceType,
    priority: task.priority,
    status: task.columnType ?? null,
    dueDate: task.dueDate,
  };
}

function toChatMessage(message: AiMessage): ChatMessage {
  return {
    id: message.id,
    sender: message.role === 'USER' ? 'user' : 'assistant',
    text: message.content,
    tasks: message.result ?? [],
    createdProject: message.createdProject,
    staticResponse: message.staticResponse,
  };
}

export function AiAssistantScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const user = useAuthStore((s) => s.user);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const online = useWorkspaceStore((s) => s.online);
  const pendingTaskEdits = useWorkspaceStore((s) => s.pendingTaskEdits);
  const personalWorkspaceId = useWorkspaceStore((s) => s.personalWorkspace?.id);
  const selectWorkspace = useWorkspaceStore((s) => s.selectWorkspace);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadId, setThreadId] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [recentChats, setRecentChats] = useState<AiConversationSummary[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [loadingMoreRecent, setLoadingMoreRecent] = useState(false);
  const [recentChatsError, setRecentChatsError] = useState<string | null>(null);
  const [recentCursor, setRecentCursor] = useState<string | null>(null);
  const [hasMoreRecent, setHasMoreRecent] = useState(false);
  const nextMsgId = useRef(0);

  const firstName = useMemo(() => {
    const raw = user?.name?.trim();
    return raw ? raw.split(/\s+/)[0] : 'there';
  }, [user?.name]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setInput('');
    setSending(true);
    const userMessageId = `u-${nextMsgId.current++}`;
    setMessages((prev) => [...prev, {
      id: userMessageId,
      sender: 'user',
      text: trimmed,
    }]);

    try {
      const response = await aiApi.query({
        message: trimmed,
        ...(threadId ? { threadId } : {}),
        ...(activeWorkspaceId ? { organizationId: activeWorkspaceId } : {}),
      });
      setThreadId(response.threadId);
      setMessages((prev) => [...prev, {
        id: `a-${nextMsgId.current++}`,
        sender: 'assistant',
        text: response.aiResponse || (response.awaitingClarification
          ? 'Could you clarify what you would like me to find?'
          : 'I could not find a response for that request.'),
        tasks: response.result ?? [],
        createdProject: response.createdProject,
      }]);
      void refreshRecentChats();
    } catch (error) {
      setMessages((prev) => [...prev.filter((item) => item.id !== userMessageId), {
        id: `a-${nextMsgId.current++}`,
        sender: 'assistant',
        text: `I could not complete that request. ${getAssistantErrorMessage(error)}`,
      }]);
      setInput(trimmed);
    } finally {
      setSending(false);
    }
  };

  const sendStaticPrompt = async (promptType: AiStaticPromptType) => {
    if (sending) return;
    setSending(true);
    try {
      let payload: {
        items?: Record<string, unknown>[];
        summary?: Record<string, number>;
        total?: number;
      };

      if (promptType === 'SHOW_MY_TASKS' || promptType === 'SHOW_TODAYS_TASKS') {
        const tasks = await tasksApi.listMy();
        const relevantTasks = promptType === 'SHOW_TODAYS_TASKS'
          ? tasks.filter((task) => {
              if (!task.dueDate) return false;
              const due = new Date(task.dueDate);
              const now = new Date();
              return due.toDateString() === now.toDateString();
            })
          : tasks;
        payload = {
          items: relevantTasks.slice(0, 50).map(toAiTask) as unknown as Record<string, unknown>[],
          total: relevantTasks.length,
        };
      } else {
        const isPersonal = activeWorkspaceId === personalWorkspaceId;
        const overview = await tasksApi.dashboard(activeWorkspaceId
          ? { workspaceType: isPersonal ? 'PERSONAL' : 'ORGANIZATION',
              ...(!isPersonal ? { organizationId: activeWorkspaceId } : {}) }
          : undefined);
        if (promptType === 'SHOW_MY_PROJECTS') {
          payload = {
            items: overview.projects.slice(0, 50).map((project) => ({
              projectId: project.id,
              projectName: project.name,
              organizationId: project.organizationId,
              organizationName: project.organizationName,
              workspaceType: project.workspaceType,
              description: project.description,
              status: project.status,
              priority: project.priority,
              dueDate: project.dueDate,
              boardCount: project.boardCount,
              taskCount: project.taskCount,
            })),
            total: overview.projects.length,
          };
        } else {
          const stats = overview.taskStats;
          payload = {
            summary: {
              total: stats?.total ?? overview.tasks.length,
              completed: stats?.completed ?? overview.tasks.filter((task) => task.columnType === 'DONE').length,
              overdue: stats?.overdue ?? 0,
              dueSoon: stats?.dueSoon ?? 0,
            },
            total: stats?.total ?? overview.tasks.length,
          };
        }
      }

      const response = await aiApi.recordStaticPrompt({
        ...(threadId ? { threadId } : {}),
        promptType,
        ...payload,
      });
      setThreadId(response.threadId);
      setMessages((prev) => [
        ...prev,
        toChatMessage(response.userMessage),
        toChatMessage(response.assistantMessage),
      ]);
      void refreshRecentChats();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      setMessages((prev) => [...prev, {
        id: `a-${nextMsgId.current++}`,
        sender: 'assistant',
        text: `I could not load that information. ${message}`,
      }]);
    } finally {
      setSending(false);
    }
  };

  const refreshRecentChats = async () => {
    setLoadingRecent(true);
    setRecentChatsError(null);
    try {
      const response = await aiApi.getConversations();
      setRecentChats(response.data);
      setRecentCursor(response.nextCursor);
      setHasMoreRecent(response.hasMore);
    } catch (error) {
      setRecentChatsError(
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setLoadingRecent(false);
    }
  };

  const loadMoreRecentChats = async () => {
    if (!recentCursor || loadingMoreRecent) return;
    setLoadingMoreRecent(true);
    try {
      const response = await aiApi.getConversations(30, recentCursor);
      setRecentChats((current) => [...current, ...response.data]);
      setRecentCursor(response.nextCursor);
      setHasMoreRecent(response.hasMore);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      Alert.alert('Could not load more chats', message);
    } finally {
      setLoadingMoreRecent(false);
    }
  };

  const confirmDeleteRecentChat = (chat: AiConversationSummary) => {
    Alert.alert('Delete conversation?', `“${chat.title || 'New conversation'}” will be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void aiApi.deleteConversation(chat.threadId).then(() => {
            setRecentChats((current) => current.filter((item) => item.threadId !== chat.threadId));
            if (threadId === chat.threadId) {
              setThreadId(undefined);
              setMessages([]);
            }
          }).catch((error: unknown) => {
            const message = error instanceof Error ? error.message : 'Please try again.';
            Alert.alert('Could not delete chat', message);
          });
        },
      },
    ]);
  };

  const showRecentChats = () => {
    setRecentOpen(true);
    void refreshRecentChats();
  };

  const openRecentChat = async (chat: AiConversationSummary) => {
    setLoadingRecent(true);
    try {
      const response = await aiApi.getMessages(chat.threadId);
      setThreadId(chat.threadId);
      setMessages(response.data.map(toChatMessage));
      setRecentOpen(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      setMessages((prev) => [...prev, {
        id: `a-${nextMsgId.current++}`,
        sender: 'assistant',
        text: `I could not open that conversation. ${message}`,
      }]);
      setRecentOpen(false);
    } finally {
      setLoadingRecent(false);
    }
  };

  const openTask = async (task: AiTaskResult) => {
    if (task.organizationId && task.organizationId !== activeWorkspaceId) {
      await selectWorkspace(task.organizationId);
    }
    navigation.navigate('TaskDetails', { taskId: task.taskId });
  };

  const openProject = async (project: { projectId: string; organizationId?: string | null }) => {
    if (project.organizationId && project.organizationId !== activeWorkspaceId) {
      await selectWorkspace(project.organizationId);
    }
    navigation.navigate('ProjectDetails', { projectId: project.projectId });
  };

  const startNewChat = () => {
    if (sending) return;
    setMessages([]);
    setThreadId(undefined);
    setRecentOpen(false);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader
        title="AI Assistant"
        badge="Beta"
        rightElement={
          <View style={styles.headerActions}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Recent chats" onPress={showRecentChats} style={styles.refreshBtn}>
              <History size={19} color={COLORS.text} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={startNewChat} style={styles.refreshBtn}>
              <Plus size={20} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        }
      />

      <OfflineStatusBanner online={online} pendingTaskEdits={pendingTaskEdits} />

      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollBody}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 ? (
            <View style={styles.welcomeWrap}>
              <AiRobotMascot />
              <View style={styles.greetingCard}>
                <Text style={styles.greetingTitle}>Hi {firstName}! 👋</Text>
                <Text style={styles.greetingSub}>Ask me about your tasks and projects.</Text>
              </View>
              <View style={styles.promptsWrap}>
                {STATIC_PROMPTS.map((prompt) => (
                  <TouchableOpacity
                    key={prompt.type}
                    activeOpacity={0.8}
                    style={[styles.promptPill, sending && styles.disabled]}
                    disabled={sending}
                    onPress={() => void sendStaticPrompt(prompt.type)}
                  >
                    <Text style={styles.promptText}>{prompt.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {sending && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.loadingText}>Loading…</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.chatFeed}>
              {messages.map((message) => (
                <View key={message.id} style={[
                  styles.messageGroup,
                  message.sender === 'user' && styles.userMessageGroup,
                ]}>
                  <View style={[
                    styles.bubble,
                    message.sender === 'user' ? styles.userBubble : styles.assistantBubble,
                  ]}>
                    <Text style={[
                      styles.bubbleText,
                      message.sender === 'user' && styles.userBubbleText,
                    ]}>{message.text}</Text>
                  </View>
                  {!!message.tasks?.length && (
                    <View style={styles.taskCards}>
                      {message.tasks.map((task) => (
                        <TouchableOpacity
                          key={task.taskId}
                          accessibilityRole="button"
                          activeOpacity={0.75}
                          style={styles.taskCard}
                          onPress={() => void openTask(task)}
                        >
                          <Text style={styles.taskTitle} numberOfLines={2}>{task.taskName}</Text>
                          <View style={styles.taskMeta}>
                            {!!task.status && <Text style={styles.taskMetaText}>{task.status.replace('_', ' ')}</Text>}
                            {!!task.priority && <Text style={styles.taskMetaText}>{task.priority}</Text>}
                          </View>
                          {!!task.projectName && <Text style={styles.taskProject} numberOfLines={1}>{task.projectName}</Text>}
                          {!!task.dueDate && <Text style={styles.taskDue}>Due {formatDueShort(task.dueDate)}</Text>}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                  {!!message.createdProject && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Open project ${message.createdProject.name}`}
                      activeOpacity={0.75}
                      style={styles.createdProjectCard}
                      onPress={() => void openProject(message.createdProject!)}
                    >
                      <Text style={styles.createdProjectEyebrow}>PROJECT CREATED</Text>
                      <Text style={styles.taskTitle} numberOfLines={2}>{message.createdProject.name}</Text>
                      <Text style={styles.createdProjectAction}>Open project</Text>
                    </TouchableOpacity>
                  )}
                  {!!message.staticResponse && (
                    <StaticResponseView
                      response={message.staticResponse}
                      onTaskPress={openTask}
                      onProjectPress={openProject}
                    />
                  )}
                </View>
              ))}
              {sending && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.loadingText}>Thinking…</Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        <View style={styles.composerBar}>
          <View style={styles.composerInputWrap}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Ask about tasks or projects..."
              placeholderTextColor="#9AA0B5"
              style={styles.composerInput}
              onSubmitEditing={() => void sendMessage(input)}
              returnKeyType="send"
              editable={!sending}
            />
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Send message"
            activeOpacity={0.85}
            disabled={!input.trim() || sending}
            style={[styles.sendCircle, (!input.trim() || sending) && styles.disabled]}
            onPress={() => void sendMessage(input)}
          >
            {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <ArrowRight size={19} color="#FFFFFF" />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
      <Modal visible={recentOpen} transparent animationType="slide" onRequestClose={() => setRecentOpen(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalDismiss} activeOpacity={1} onPress={() => setRecentOpen(false)} />
          <View style={styles.recentSheet}>
            <View style={styles.recentHeader}>
              <View>
                <Text style={styles.recentTitle}>Recent chats</Text>
                <Text style={styles.recentSubtitle}>{recentChats.length} {recentChats.length === 1 ? 'chat' : 'chats'}</Text>
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close recent chats" onPress={() => setRecentOpen(false)} style={styles.refreshBtn}>
                <X size={19} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.newChatButton} onPress={startNewChat}>
              <Plus size={17} color={COLORS.primary} />
              <Text style={styles.newChatText}>New chat</Text>
            </TouchableOpacity>
            {loadingRecent && recentChats.length === 0 ? (
              <ActivityIndicator color={COLORS.primary} style={styles.recentLoader} />
            ) : recentChatsError ? (
              <View style={styles.recentError}>
                <Text style={styles.recentErrorText}>{recentChatsError}</Text>
                <TouchableOpacity onPress={() => void refreshRecentChats()}>
                  <Text style={styles.retryButtonText}>Try again</Text>
                </TouchableOpacity>
              </View>
            ) : recentChats.length === 0 ? (
              <Text style={styles.emptyRecent}>No recent chats yet. Start a conversation and it will appear here.</Text>
            ) : (
              <ScrollView style={styles.recentList}>
                {recentChats.map((chat) => (
                  <View key={chat.threadId} style={styles.recentItem}>
                    <TouchableOpacity style={styles.recentChatContent} onPress={() => void openRecentChat(chat)} disabled={loadingRecent}>
                      <Text style={styles.recentItemTitle} numberOfLines={1}>{chat.title || 'New conversation'}</Text>
                      <Text style={styles.recentPreview} numberOfLines={2}>{chat.preview}</Text>
                      <View style={styles.recentDateRow}>
                        <Clock3 size={12} color={COLORS.textMuted} />
                        <Text style={styles.recentDate}>{new Date(chat.lastActiveAt).toLocaleDateString()}</Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${chat.title || 'conversation'}`}
                      style={styles.deleteChatButton}
                      onPress={() => confirmDeleteRecentChat(chat)}
                    >
                      <Trash2 size={17} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  </View>
                ))}
                {hasMoreRecent ? (
                  <TouchableOpacity
                    style={styles.loadMoreButton}
                    onPress={() => void loadMoreRecentChats()}
                    disabled={loadingMoreRecent}
                  >
                    {loadingMoreRecent ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
                    <Text style={styles.loadMoreText}>{loadingMoreRecent ? 'Loading…' : 'Load more chats'}</Text>
                  </TouchableOpacity>
                ) : null}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function StaticResponseView({
  response,
  onTaskPress,
  onProjectPress,
}: {
  response: AiStaticResponseMetadata;
  onTaskPress: (task: AiTaskResult) => void;
  onProjectPress: (project: { projectId: string; organizationId?: string | null }) => void;
}) {
  const summary = response.summary ?? {};
  if (response.promptType === 'SHOW_TASK_SUMMARY') {
    const entries = [
      ['Total', summary.total ?? response.total ?? 0],
      ['Completed', summary.completed ?? 0],
      ['Overdue', summary.overdue ?? 0],
      ['Due soon', summary.dueSoon ?? 0],
    ];
    return <View style={styles.summaryGrid}>{entries.map(([label, value]) => (
      <View key={String(label)} style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>{label}</Text>
        <Text style={styles.summaryValue}>{value}</Text>
      </View>
    ))}</View>;
  }

  const items = response.items ?? [];
  return (
    <View style={styles.staticResults}>
      <Text style={styles.staticResultsTitle}>{response.promptType === 'SHOW_MY_PROJECTS' ? 'Projects' : response.promptType === 'SHOW_TODAYS_TASKS' ? "Today's tasks" : 'Tasks'} · {response.total ?? items.length}</Text>
      {items.map((raw, index) => {
        const item = raw as Record<string, unknown>;
        const title = String(item.taskName ?? item.projectName ?? 'Item');
        const meta = [item.status, item.priority, item.projectName].filter(Boolean).join(' · ');
        const isProject = response.promptType === 'SHOW_MY_PROJECTS';
        const cardContent = <>
          <Text style={styles.taskTitle} numberOfLines={2}>{title}</Text>
          {!!meta && <Text style={styles.taskProject} numberOfLines={1}>{meta}</Text>}
          {!!item.dueDate && <Text style={styles.taskDue}>Due {formatDueShort(String(item.dueDate))}</Text>}
        </>;
        if (isProject && typeof item.projectId === 'string') {
          return (
            <TouchableOpacity
              key={item.projectId}
              accessibilityRole="button"
              activeOpacity={0.75}
              style={styles.staticResultCard}
              onPress={() => onProjectPress({
                projectId: item.projectId as string,
                organizationId: typeof item.organizationId === 'string' ? item.organizationId : null,
              })}
            >
              {cardContent}
            </TouchableOpacity>
          );
        }
        if (typeof item.taskId === 'string') {
          return (
            <TouchableOpacity
              key={item.taskId}
              accessibilityRole="button"
              activeOpacity={0.75}
              style={styles.staticResultCard}
              onPress={() => onTaskPress(item as unknown as AiTaskResult)}
            >
              {cardContent}
            </TouchableOpacity>
          );
        }
        return <View key={index} style={styles.staticResultCard}>{cardContent}</View>;
      })}
      {items.length === 0 && <Text style={styles.emptyRecent}>No items found.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  keyboardArea: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  refreshBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  scrollBody: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 20 },
  welcomeWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  greetingCard: { marginTop: 12, backgroundColor: COLORS.surfaceMuted, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 18, alignItems: 'center' },
  greetingTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  greetingSub: { marginTop: 3, fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },
  promptsWrap: { marginTop: 22, alignItems: 'center', gap: 10 },
  promptPill: { backgroundColor: COLORS.surface, borderRadius: RADIUS.full, paddingHorizontal: 20, paddingVertical: 11, borderWidth: 1, borderColor: COLORS.border, ...CARD_SHADOW },
  promptText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  chatFeed: { gap: 14, paddingTop: 10 },
  messageGroup: { alignItems: 'flex-start', gap: 8 },
  userMessageGroup: { alignItems: 'flex-end' },
  bubble: { maxWidth: '88%', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16 },
  userBubble: { backgroundColor: COLORS.primary, borderBottomRightRadius: 4 },
  assistantBubble: { backgroundColor: COLORS.surface, borderBottomLeftRadius: 4, ...CARD_SHADOW },
  bubbleText: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  userBubbleText: { color: '#FFFFFF' },
  taskCards: { width: '100%', gap: 8 },
  createdProjectCard: { width: '100%', backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, padding: 14, ...CARD_SHADOW },
  createdProjectEyebrow: { color: COLORS.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 0.7, marginBottom: 5 },
  createdProjectAction: { color: COLORS.primary, fontSize: 12, fontWeight: '700', marginTop: 9 },
  taskCard: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, padding: 13, ...CARD_SHADOW },
  taskTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  taskMeta: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  taskMetaText: { color: COLORS.textSecondary, backgroundColor: COLORS.surfaceMuted, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '600' },
  taskProject: { color: COLORS.textSecondary, fontSize: 12, marginTop: 8 },
  taskDue: { color: COLORS.textSecondary, fontSize: 12, marginTop: 4 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  loadingText: { color: COLORS.textSecondary, fontSize: 13 },
  retryButton: { paddingHorizontal: 10, paddingVertical: 6 },
  retryButtonText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  recentError: { alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 30 },
  recentErrorText: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center' },
  composerBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 10, backgroundColor: COLORS.background },
  composerInputWrap: { flex: 1, minHeight: 46, backgroundColor: COLORS.surface, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 16, justifyContent: 'center' },
  composerInput: { fontSize: 14, color: COLORS.text, paddingVertical: 10 },
  sendCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW },
  disabled: { opacity: 0.55 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 20, 40, 0.35)' },
  modalDismiss: { ...StyleSheet.absoluteFill },
  recentSheet: { maxHeight: '82%', minHeight: 300, backgroundColor: COLORS.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 30 },
  recentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recentTitle: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  recentSubtitle: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  newChatButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, marginTop: 14, backgroundColor: COLORS.surface },
  newChatText: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  recentList: { marginTop: 12 },
  recentItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  recentChatContent: { flex: 1, paddingRight: 8 },
  deleteChatButton: { width: 36, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  recentItemTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  recentPreview: { color: COLORS.textSecondary, fontSize: 12, marginTop: 4, lineHeight: 17 },
  recentDateRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 7 },
  recentDate: { color: COLORS.textMuted, fontSize: 11 },
  loadMoreButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, margin: 8, borderRadius: 12, backgroundColor: COLORS.surfaceMuted },
  loadMoreText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  recentLoader: { marginTop: 35 },
  emptyRecent: { color: COLORS.textSecondary, textAlign: 'center', fontSize: 13, lineHeight: 19, paddingHorizontal: 20, paddingVertical: 30 },
  staticResults: { width: '100%', gap: 8 },
  staticResultsTitle: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  staticResultCard: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 12, padding: 12 },
  summaryGrid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryCard: { width: '48%', flexGrow: 1, backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 12, padding: 12 },
  summaryLabel: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  summaryValue: { color: COLORS.text, fontSize: 20, fontWeight: '700', marginTop: 4 },
});
