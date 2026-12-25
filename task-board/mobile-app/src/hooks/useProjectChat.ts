import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createClient,
  type PubSubClient,
  type RealtimeChannel,
  type TokenRequest,
} from '@ably/pubsub-device';
import { chatApi } from '../api/endpoints';
import { useSummaryCacheStore } from '../lib/swr-cache';
import { useAuthStore } from '../store/auth.store';
import type { ChatMessage } from '../types/models';

function chatCacheKey(projectId: string): string {
  return `chat-messages:${projectId}`;
}

function readChatCache(projectId: string): ChatMessage[] | undefined {
  return useSummaryCacheStore.getState().getEntry<ChatMessage[]>(chatCacheKey(projectId))?.data;
}

export function useProjectChat(projectId: string) {
  // SWR: revisiting the Chat tab shows the previous messages instantly
  // (no skeleton) while history revalidates in the background below.
  const [messages, setMessages] = useState<ChatMessage[]>(() => readChatCache(projectId) ?? []);
  const [loading, setLoading] = useState(() => readChatCache(projectId) === undefined);
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [presenceReady, setPresenceReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewers, setViewers] = useState<
    { memberKey: string; userId: string; name: string }[]
  >([]);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const user = useAuthStore((state) => state.user);

  const upsertMessage = useCallback((incoming: ChatMessage) => {
    setMessages((prev) => {
      const index = prev.findIndex((m) => m.id === incoming.id);
      if (index === -1) return [...prev, incoming];
      const next = [...prev];
      next[index] = incoming;
      return next;
    });
  }, []);

  const removeMessage = useCallback((messageId: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  // Persist every message list to the SWR cache (cleared on workspace reset)
  // so the next mount of this chat renders instantly.
  useEffect(() => {
    if (messages.length > 0) {
      useSummaryCacheStore.getState().setEntry(chatCacheKey(projectId), messages);
    }
  }, [messages, projectId]);

  useEffect(() => {
    let cancelled = false;
    let client: PubSubClient | null = null;
    // Subscribe FIRST and buffer incoming messages until history has loaded,
    // then merge (deduped by id). Loading history in parallel with the
    // subscription could miss messages published between the REST snapshot
    // and the subscription attaching.
    let historyLoaded = false;
    const buffered: ChatMessage[] = [];
    const bufferedDeletedIds = new Set<string>();
    const bufferMessage = (incoming: ChatMessage) => {
      const index = buffered.findIndex((m) => m.id === incoming.id);
      if (index === -1) buffered.push(incoming);
      else buffered[index] = incoming;
    };
    // Seed from cache instead of clearing: previous messages stay visible
    // while the REST history revalidates and merges below.

    const start = async () => {
      try {
        const probe = await chatApi.createRealtimeToken(projectId);
        if (cancelled) return;
        setConfigured(probe.configured);
        if (probe.configured) {
          client = createClient({
            clientId: probe.clientId,
            authCallback: async (_tokenParams, callback) => {
              try {
                const res = await chatApi.createRealtimeToken(projectId);
                if (!res.tokenRequest) {
                  callback('Chat token unavailable', null);
                  return;
                }
                callback(null, res.tokenRequest as TokenRequest);
              } catch (err) {
                callback(err instanceof Error ? err.message : 'Chat auth failed', null);
              }
            },
          });

          client.connection.on('connected', () => {
            if (!cancelled) setConnected(true);
          });
          client.connection.on('disconnected', () => {
            if (!cancelled) setConnected(false);
          });
          client.connection.on('suspended', () => {
            if (!cancelled) setConnected(false);
          });
          client.connection.on('failed', () => {
            if (!cancelled) setConnected(false);
          });
          client.connection.on('closed', () => {
            if (!cancelled) setConnected(false);
          });

          const channel = client.channels.get(`project:${projectId}:chat`);
          channelRef.current = channel;
          await channel.subscribe('message', (message) => {
            if (cancelled) return;
            const data = message.data as ChatMessage | undefined;
            if (!data?.id) return;
            if (!historyLoaded) {
              bufferMessage(data);
            } else {
              upsertMessage(data);
            }
          });
          await channel.subscribe('message_deleted', (message) => {
            if (cancelled) return;
            const data = message.data as { id?: string } | undefined;
            if (!data?.id) return;
            if (!historyLoaded) {
              bufferedDeletedIds.add(data.id);
            } else {
              removeMessage(data.id);
            }
          });

          const applyPresence = (presenceMessage: {
            action: string;
            clientId: string;
            memberKey: string;
            data?: { name?: string };
          }) => {
            if (presenceMessage.action === 'leave' || presenceMessage.action === 'absent') {
              setViewers((current) =>
                current.filter((viewer) => viewer.memberKey !== presenceMessage.memberKey),
              );
              return;
            }
            setViewers((current) => {
              const next = current.filter(
                (viewer) => viewer.memberKey !== presenceMessage.memberKey,
              );
              next.push({
                memberKey: presenceMessage.memberKey,
                userId: presenceMessage.clientId,
                name: presenceMessage.data?.name ?? 'Project member',
              });
              return next;
            });
          };

          try {
            await channel.presence.subscribe(
              ['enter', 'update', 'leave', 'present', 'absent'],
              applyPresence,
            );
            if (!cancelled) {
              await channel.presence.enter({ name: user?.name ?? 'Project member' });
              const currentViewers = await channel.presence.get();
              if (cancelled) return;
              setViewers(
                currentViewers
                  .filter((member) => member.action !== 'absent' && member.action !== 'leave')
                  .map((member) => ({
                    memberKey: member.memberKey,
                    userId: member.clientId,
                    name:
                      (member.data as { name?: string } | null)?.name ??
                      'Project member',
                  })),
              );
              setPresenceReady(true);
            }
          } catch {
            // Presence is optional; chat history and messaging remain available.
          }
        }
      } catch {
        if (!cancelled) {
          setConfigured(false);
          setConnected(false);
        }
      }

      if (cancelled) return;

      try {
        const res = await chatApi.listMessages(projectId, 1, 50);
        if (cancelled) return;
        // Synchronous merge: no Ably callback can interleave here.
        // Buffered edits win over the REST snapshot; buffered hard-deletes
        // drop their messages entirely.
        historyLoaded = true;
        const bufferedById = new Map(buffered.map((m) => [m.id, m]));
        const seen = new Set(res.data.map((m) => m.id));
        const merged = res.data
          .filter((m) => !bufferedDeletedIds.has(m.id))
          .map((m) => bufferedById.get(m.id) ?? m);
        const extra = buffered.filter(
          (m) => !seen.has(m.id) && !bufferedDeletedIds.has(m.id),
        );
        setMessages([...merged, ...extra]);
      } catch {
        if (!cancelled) {
          historyLoaded = true;
          // Preserve cached messages on a failed revalidation (SWR);
          // only fall back to buffered realtime messages when uncached.
          if (readChatCache(projectId) === undefined) {
            setMessages(buffered.filter((m) => !bufferedDeletedIds.has(m.id)));
          }
          setError('Could not load chat messages.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void start();

    return () => {
      cancelled = true;
      channelRef.current?.presence.unsubscribe();
      void channelRef.current?.unsubscribe();
      channelRef.current = null;
      client?.close();
    };
  }, [projectId, upsertMessage, removeMessage, user?.name]);

  const sendMessage = useCallback(
    async (body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return false;
      setSending(true);
      setError(null);
      try {
        const created = await chatApi.sendMessage(projectId, trimmed);
        upsertMessage(created);
        return true;
      } catch {
        setError('Could not send message.');
        return false;
      } finally {
        setSending(false);
      }
    },
    [projectId, upsertMessage],
  );

  const editMessage = useCallback(
    async (messageId: string, body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return false;
      setError(null);
      try {
        const updated = await chatApi.editMessage(projectId, messageId, trimmed);
        upsertMessage(updated);
        return true;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not edit message.',
        );
        return false;
      }
    },
    [projectId, upsertMessage],
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      setError(null);
      try {
        const res = await chatApi.deleteMessage(projectId, messageId);
        if (res.hardDeleted) {
          removeMessage(messageId);
        } else if (res.message) {
          upsertMessage(res.message);
        }
        return true;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not delete message.',
        );
        return false;
      }
    },
    [projectId, removeMessage, upsertMessage],
  );

  return {
    messages,
    loading,
    sending,
    connected,
    configured,
    presenceReady,
    error,
    viewers,
    sendMessage,
    editMessage,
    deleteMessage,
  };
}
