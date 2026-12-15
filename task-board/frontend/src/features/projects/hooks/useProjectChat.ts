import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createClient,
  type PubSubClient,
  type RealtimeChannel,
  type TokenRequest,
} from '@ably/pubsub-device';
import { useAuthStore } from '../../auth/store/auth.store';
import { projectChatApi, projectFilesApi } from '../api/project-chat.api';
import type { ProjectChatMessage, ProjectFileRecord } from '../types/project.types';

export function useProjectChat(projectId: string) {
  const token = useAuthStore((s) => s.accessToken);
  const [messages, setMessages] = useState<ProjectChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);

  const upsertMessage = useCallback((incoming: ProjectChatMessage) => {
    const normalized: ProjectChatMessage = {
      ...incoming,
      attachments: incoming.attachments ?? [],
    };
    setMessages((prev) =>
      prev.some((m) => m.id === normalized.id)
        ? prev.map((m) => (m.id === normalized.id ? normalized : m))
        : [...prev, normalized],
    );
  }, []);

  const removeMessage = useCallback((messageId: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  const refreshMessages = useCallback(async () => {
    if (!token || !projectId) return;
    try {
      const res = await projectChatApi.listMessages(projectId, { page: 1, limit: 100 }, token);
      setMessages(
        res.data.map((m) => ({
          ...m,
          attachments: m.attachments ?? [],
        })),
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chat messages.');
    } finally {
      setLoading(false);
    }
  }, [projectId, token]);

  useEffect(() => {
    if (!token || !projectId) return;

    let cancelled = false;
    let client: PubSubClient | null = null;
    setLoading(true);
    setError(null);

    // Subscribe FIRST and buffer incoming messages until history has loaded,
    // then merge (buffered edits win, buffered hard-deletes drop theirs).
    // Loading history in parallel with subscribing could miss messages
    // published between the REST snapshot and the subscription attaching.
    let historyLoaded = false;
    const buffered: ProjectChatMessage[] = [];
    const bufferedDeletedIds = new Set<string>();
    const bufferMessage = (incoming: ProjectChatMessage) => {
      const normalized = {
        ...incoming,
        attachments: incoming.attachments ?? [],
      };
      const index = buffered.findIndex((m) => m.id === normalized.id);
      if (index === -1) buffered.push(normalized);
      else buffered[index] = normalized;
    };

    const start = async () => {
      try {
        const probe = await projectChatApi.createRealtimeToken(projectId, token);
        if (cancelled) return;
        setConfigured(probe.configured);
        if (probe.configured && probe.tokenRequest) {
          client = createClient({
            clientId: probe.clientId,
            authCallback: async (_tokenParams, callback) => {
              try {
                const activeToken = useAuthStore.getState().accessToken;
                const res = await projectChatApi.createRealtimeToken(projectId, activeToken);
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

          const channel = client.channels.get(probe.channelName || `project:${projectId}:chat`);
          channelRef.current = channel;
          await channel.subscribe('message', (msg) => {
            if (cancelled) return;
            const data = msg.data as ProjectChatMessage | undefined;
            if (!data?.id) return;
            if (!historyLoaded) {
              bufferMessage(data);
            } else {
              upsertMessage(data);
            }
          });
          await channel.subscribe('message_deleted', (msg) => {
            if (cancelled) return;
            const data = msg.data as { id?: string } | undefined;
            if (!data?.id) return;
            if (!historyLoaded) {
              bufferedDeletedIds.add(data.id);
            } else {
              removeMessage(data.id);
            }
          });
        }
      } catch {
        if (!cancelled) {
          setConfigured(false);
          setConnected(false);
        }
      }

      if (cancelled) return;

      try {
        const res = await projectChatApi.listMessages(projectId, { page: 1, limit: 100 }, token);
        if (cancelled) return;
        // Synchronous merge: no Ably callback can interleave here.
        historyLoaded = true;
        const history = res.data.map((m) => ({
          ...m,
          attachments: m.attachments ?? [],
        }));
        const bufferedById = new Map(buffered.map((m) => [m.id, m]));
        const seen = new Set(history.map((m) => m.id));
        const merged = history
          .filter((m) => !bufferedDeletedIds.has(m.id))
          .map((m) => bufferedById.get(m.id) ?? m);
        const extra = buffered.filter(
          (m) => !seen.has(m.id) && !bufferedDeletedIds.has(m.id),
        );
        setMessages([...merged, ...extra]);
      } catch (err) {
        if (!cancelled) {
          historyLoaded = true;
          setMessages(buffered.filter((m) => !bufferedDeletedIds.has(m.id)));
          setError(err instanceof Error ? err.message : 'Could not load chat messages.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void start();

    return () => {
      cancelled = true;
      void channelRef.current?.unsubscribe();
      channelRef.current = null;
      client?.close();
    };
  }, [projectId, token, upsertMessage, removeMessage]);

  const sendMessage = useCallback(
    async (body: string, pendingFiles: File[] = []): Promise<boolean> => {
      const trimmed = body.trim();
      if (!trimmed && pendingFiles.length === 0) return false;
      setSending(true);
      setError(null);
      try {
        const uploadedFiles: ProjectFileRecord[] = [];
        for (const file of pendingFiles) {
          const uploaded = await projectFilesApi.upload(projectId, file, token);
          uploadedFiles.push(uploaded);
        }

        const created = await projectChatApi.sendMessage(
          projectId,
          {
            body: trimmed || undefined,
            fileIds: uploadedFiles.length > 0 ? uploadedFiles.map((f) => f.id) : undefined,
          },
          token,
        );
        upsertMessage(created);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send message.');
        return false;
      } finally {
        setSending(false);
      }
    },
    [projectId, token, upsertMessage],
  );

  const editMessage = useCallback(
    async (messageId: string, body: string): Promise<boolean> => {
      const trimmed = body.trim();
      if (!trimmed) return false;
      setError(null);
      try {
        const activeToken = useAuthStore.getState().accessToken ?? token;
        const updated = await projectChatApi.editMessage(projectId, messageId, trimmed, activeToken);
        upsertMessage(updated);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not edit message.');
        return false;
      }
    },
    [projectId, token, upsertMessage],
  );

  const deleteMessage = useCallback(
    async (messageId: string): Promise<boolean> => {
      setError(null);
      try {
        const activeToken = useAuthStore.getState().accessToken ?? token;
        const res = await projectChatApi.deleteMessage(projectId, messageId, activeToken);
        if (res.hardDeleted) {
          removeMessage(messageId);
        } else if (res.message) {
          upsertMessage(res.message);
        }
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not delete message.');
        return false;
      }
    },
    [projectId, token, removeMessage, upsertMessage],
  );

  return {
    messages,
    loading,
    sending,
    connected,
    configured,
    error,
    sendMessage,
    editMessage,
    deleteMessage,
    refreshMessages,
  };
}
