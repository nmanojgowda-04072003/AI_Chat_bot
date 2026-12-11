import { useCallback, useEffect, useRef, useState } from 'react';
import { useSocket } from '../auth/SocketContext';

/** Throttled outgoing typing events; incoming typing state expires after 4 s. */
export function useTyping(conversationId: string | undefined, enabled: boolean) {
  const { socket } = useSocket();
  const [who, setWho] = useState<string | null>(null);
  const lastStart = useRef(0);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!socket || !conversationId) return;
    const onUpdate = (p: { conversationId: string; name: string; isTyping: boolean }) => {
      if (p.conversationId !== conversationId) return;
      clearTimeout(hideTimer.current);
      if (p.isTyping) {
        setWho(p.name);
        hideTimer.current = setTimeout(() => setWho(null), 4000);
      } else setWho(null);
    };
    socket.on('typing:update', onUpdate);
    return () => { socket.off('typing:update', onUpdate); clearTimeout(hideTimer.current); clearTimeout(stopTimer.current); };
  }, [socket, conversationId]);

  const stop = useCallback(() => {
    clearTimeout(stopTimer.current);
    if (socket && conversationId && lastStart.current) socket.emit('typing:stop', { conversationId });
    lastStart.current = 0;
  }, [socket, conversationId]);

  const notifyTyping = useCallback(() => {
    if (!socket || !conversationId || !enabled) return;
    const now = Date.now();
    if (now - lastStart.current >= 2000) {
      socket.emit('typing:start', { conversationId });
      lastStart.current = now;
    }
    clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(stop, 3000);
  }, [socket, conversationId, enabled, stop]);

  return { typingName: who, notifyTyping, stopTyping: stop };
}

