/*
 * AI Assistant screen — disabled for now. Re-enable in a future release by
 * removing this block comment, restoring the `AiAssistant: undefined;` route
 * type in src/navigation/types.ts, and adding the Tab.Screen in RootNavigator.tsx.
 */
import React, { useMemo, useRef, useState } from 'react';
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
import { ArrowRight, RotateCw } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { formatDueShort, ScreenHeader } from '../components/Common';
import { AiRobotMascot } from '../components/Illustrations';
import { useAuthStore } from '../store/auth.store';
import { useWorkspaceStore } from '../store/workspace.store';
import { CARD_SHADOW, COLORS, RADIUS } from '../theme/tokens';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Show my pending tasks',
  "What's next this week?",
  'Project status summary',
];

export function AiAssistantScreen() {
  const navigation = useNavigation();
  const user = useAuthStore((s) => s.user);
  const { tasks, projects } = useWorkspaceStore();

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const nextMsgId = useRef(0);

  const firstName = useMemo(() => {
    const raw = user?.name?.trim();
    if (!raw) return 'Alex';
    return raw.split(/\s+/)[0];
  }, [user?.name]);

  const buildAssistantReply = (prompt: string): string => {
    const q = prompt.toLowerCase();
    const pending = tasks.filter((t) => !t.completedAt && t.columnType !== 'DONE');
    const completed = tasks.filter((t) => Boolean(t.completedAt) || t.columnType === 'DONE');

    if (q.includes('pending')) {
      if (pending.length === 0) {
        return 'You have 0 pending tasks right now. Everything in your workspace is complete!';
      }
      const top = pending
        .slice(0, 5)
        .map((t) => `• ${t.title} (${t.priority} • ${formatDueShort(t.dueDate)})`)
        .join('\n');
      return `You have ${pending.length} pending task(s):\n${top}`;
    }

    if (q.includes('week') || q.includes('next') || q.includes('upcoming')) {
      const withDue = pending
        .filter((t) => Boolean(t.dueDate))
        .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());
      if (withDue.length === 0) {
        return 'No scheduled deadlines are upcoming yet. Set due dates on your tasks to see them here.';
      }
      const list = withDue
        .slice(0, 5)
        .map((t) => `• ${t.title} — ${formatDueShort(t.dueDate)}`)
        .join('\n');
      return `Here is what is coming up next:\n${list}`;
    }

    if (q.includes('project') || q.includes('summary') || q.includes('status')) {
      if (projects.length === 0) {
        return 'You do not have any projects in the active workspace yet.';
      }
      const lines = projects
        .slice(0, 5)
        .map((p) => {
          const pTasks = tasks.filter((t) => t.projectId === p.id);
          const done = pTasks.filter((t) => Boolean(t.completedAt) || t.columnType === 'DONE').length;
          return `• ${p.name} (${p.status}) — ${done}/${pTasks.length} completed`;
        })
        .join('\n');
      return `Workspace Project Summary (${projects.length} total):\n${lines}`;
    }

    return `Workspace snapshot: ${tasks.length} total tasks (${pending.length} pending, ${completed.length} completed) across ${projects.length} project(s). Ask about pending tasks, upcoming deadlines, or project summaries!`;
  };

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const userMsg: ChatMessage = {
      id: `u-${nextMsgId.current++}`,
      sender: 'user',
      text: trimmed,
    };
    const replyMsg: ChatMessage = {
      id: `a-${nextMsgId.current++}`,
      sender: 'assistant',
      text: buildAssistantReply(trimmed),
    };
    setMessages((prev) => [...prev, userMsg, replyMsg]);
    setInput('');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader
        title="AI Assistant"
        badge="Beta"
        onBack={() => navigation.goBack()}
        rightElement={
          <TouchableOpacity onPress={() => setMessages([])} style={styles.refreshBtn}>
            <RotateCw size={19} color={COLORS.text} />
          </TouchableOpacity>
        }
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollBody}
          showsVerticalScrollIndicator={false}
        >
          {messages.length === 0 ? (
            <View style={styles.welcomeWrap}>
              <AiRobotMascot />

              <View style={styles.greetingCard}>
                <Text style={styles.greetingTitle}>Hi {firstName}! 👋</Text>
                <Text style={styles.greetingSub}>How can I help you today?</Text>
              </View>

              <View style={styles.promptsWrap}>
                {QUICK_PROMPTS.map((prompt) => (
                  <TouchableOpacity
                    key={prompt}
                    activeOpacity={0.8}
                    style={styles.promptPill}
                    onPress={() => sendMessage(prompt)}
                  >
                    <Text style={styles.promptText}>{prompt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.chatFeed}>
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    styles.bubble,
                    m.sender === 'user' ? styles.userBubble : styles.assistantBubble,
                  ]}
                >
                  <Text
                    style={[
                      styles.bubbleText,
                      m.sender === 'user' && { color: '#FFFFFF' },
                    ]}
                  >
                    {m.text}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>

        <View style={styles.composerBar}>
          <View style={styles.composerInputWrap}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Ask anything about your tasks..."
              placeholderTextColor="#9AA0B5"
              style={styles.composerInput}
              onSubmitEditing={() => sendMessage(input)}
              returnKeyType="send"
            />
          </View>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.sendCircle}
            onPress={() => sendMessage(input)}
          >
            <ArrowRight size={19} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  refreshBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingBottom: 20,
  },
  welcomeWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  greetingCard: {
    marginTop: 12,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 18,
    alignItems: 'center',
  },
  greetingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  greetingSub: {
    marginTop: 3,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  promptsWrap: {
    marginTop: 22,
    alignItems: 'center',
    gap: 10,
  },
  promptPill: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  promptText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  chatFeed: {
    gap: 12,
    paddingTop: 10,
  },
  bubble: {
    maxWidth: '84%',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 16,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderBottomLeftRadius: 4,
    ...CARD_SHADOW,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    backgroundColor: COLORS.background,
  },
  composerInputWrap: {
    flex: 1,
    height: 46,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  composerInput: {
    fontSize: 14,
    color: COLORS.text,
  },
  sendCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARD_SHADOW,
  },
});
