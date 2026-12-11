import { useCallback } from 'react';
import { useSocket } from '../auth/SocketContext';
import { useAuth } from '../auth/AuthContext';
import type { Message, SendAck } from '../../types/api';
import { upsert } from './messageCache';

type Patch = (fn: (items: Message[]) => Message[]) => void;

/** Optimistic send with acknowledgement, 10 s timeout and safe retry (same clientMessageId). */
export function useSendMessage(conversationId: string, patch: Patch) {
  const { socket } = useSocket();
  const { user } = useAuth();

  const emit = useCallback((clientMessageId: string, content: string) => {
    const mark = (status: 'failed') =>
      patch((items) => items.map((m) => (m.clientMessageId === clientMessageId && m.status ? { ...m, status } : m)));
    if (!socket) return mark('failed');
    socket.timeout(10_000).emit('message:send', { conversationId, clientMessageId, content }, (err: Error | null, ack?: SendAck) => {
      if (err || !ack || !ack.ok) return mark('failed');
      patch((items) => upsert(items, ack.message));
    });
  }, [socket, conversationId, patch]);

  const send = useCallback((content: string) => {
    const clientMessageId = crypto.randomUUID();
    const temp: Message = {
      id: `tmp-${clientMessageId}`, seq: Number.MAX_SAFE_INTEGER, conversationId, type: 'TEXT', content,
      sender: user ? { id: user.id, name: user.name, role: user.role } : null,
      clientMessageId, createdAt: new Date().toISOString(), status: 'sending',
    };
    patch((items) => [...items, temp]);
    emit(clientMessageId, content);
  }, [conversationId, patch, emit, user]);

  const retry = useCallback((m: Message) => {
    if (!m.clientMessageId) return;
    patch((items) => items.map((x) => (x.id === m.id ? { ...x, status: 'sending' as const } : x)));
    emit(m.clientMessageId, m.content);
  }, [patch, emit]);

  return { send, retry };
}
