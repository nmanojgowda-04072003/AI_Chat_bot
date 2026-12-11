import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/apiClient';
import { useSocket } from '../auth/SocketContext';
import type { Message, MessagePage } from '../../types/api';
import { highestSeq, mergeMany, seqOf, upsert } from './messageCache';

export const messagesKey = (id: string) => ['messages', id];

/** History (30 at a time), live updates, and recovery after reconnect. */
export function useMessages(conversationId: string | undefined) {
  const qc = useQueryClient();
  const { socket } = useSocket();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const key = messagesKey(conversationId ?? 'none');

  const query = useQuery({
    queryKey: key,
    enabled: !!conversationId,
    queryFn: () => api<MessagePage>(`/api/conversations/${conversationId}/messages?limit=30`),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const patch = useCallback((fn: (items: Message[]) => Message[]) => {
    qc.setQueryData<MessagePage>(key, (old) => (old ? { ...old, items: fn(old.items) } : old));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, conversationId]);

  // keep latest items in a ref for recovery
  const itemsRef = useRef<Message[]>([]);
  itemsRef.current = query.data?.items ?? [];

  useEffect(() => {
    if (!socket || !conversationId || !query.isSuccess) return;
    const onNew = ({ message }: { message: Message }) => {
      if (message.conversationId === conversationId) patch((items) => upsert(items, message));
    };
    // Rooms are lost when a socket drops: join on every connect, then fetch what was missed.
    const joinAndRecover = () => {
      socket.emit('conversation:join', { conversationId }, async (ack: { ok: boolean }) => {
        if (!ack?.ok) return;
        try {
          const after = highestSeq(itemsRef.current);
          const r = await api<MessagePage>(`/api/conversations/${conversationId}/messages?after=${after}&limit=100`);
          if (r.items.length) patch((items) => mergeMany(items, r.items));
        } catch { /* next reconnect retries */ }
      });
    };
    socket.on('message:new', onNew);
    socket.on('connect', joinAndRecover);
    if (socket.connected) joinAndRecover();
    return () => {
      socket.off('message:new', onNew);
      socket.off('connect', joinAndRecover);
      socket.emit('conversation:leave', { conversationId });
    };
  }, [socket, conversationId, query.isSuccess, patch]);

  const loadOlder = useCallback(async () => {
    const items = itemsRef.current;
    const first = items.find((m) => !m.status);
    if (!conversationId || !first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const r = await api<MessagePage>(`/api/conversations/${conversationId}/messages?before=${seqOf(first)}&limit=30`);
      qc.setQueryData<MessagePage>(key, (old) => old && { items: mergeMany(r.items, old.items), hasMore: r.hasMore });
    } finally { setLoadingOlder(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, loadingOlder, qc]);

  return {
    messages: query.data?.items ?? [],
    hasMore: query.data?.hasMore ?? false,
    isLoading: query.isLoading,
    error: query.error as Error | null,
    refetch: query.refetch,
    loadOlder,
    loadingOlder,
    patch,
  };
}
