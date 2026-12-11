import { ReactNode, createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { createSocket } from '../../services/socket';
import { useAuth } from './AuthContext';
import type { Conversation } from '../../types/api';

export type ConnStatus = 'connected' | 'reconnecting' | 'offline' | 'recovered';
interface SocketValue { socket: Socket | null; status: ConnStatus }
const Ctx = createContext<SocketValue>({ socket: null, status: 'offline' });

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token, logout } = useAuth();
  const qc = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<ConnStatus>('offline');

  useEffect(() => {
    if (!token) { setSocket(null); return; }
    const s = createSocket(token);
    let everConnected = false;
    let timer: ReturnType<typeof setTimeout>;
    s.on('connect', () => {
      if (everConnected) {
        setStatus('recovered');
        clearTimeout(timer);
        timer = setTimeout(() => setStatus('connected'), 2000);
        qc.invalidateQueries({ queryKey: ['conversations'] });
        qc.invalidateQueries({ queryKey: ['stats'] });
      } else setStatus('connected');
      everConnected = true;
    });
    s.on('disconnect', () => setStatus('reconnecting'));
    s.on('connect_error', (err) => {
      if (err.message === 'UNAUTHENTICATED') logout(true);
      else setStatus(everConnected ? 'reconnecting' : 'offline');
    });

    // Socket events patch the TanStack cache.
    const touch = ({ conversation }: { conversation: Conversation }) => {
      qc.setQueryData(['conversation', conversation.id], conversation);
      qc.invalidateQueries({ queryKey: ['conversations'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    };
    s.on('conversation:created', touch);
    s.on('conversation:updated', touch);

    setSocket(s);
    return () => { clearTimeout(timer); s.removeAllListeners(); s.disconnect(); setSocket(null); setStatus('offline'); };
  }, [token, logout, qc]);

  return <Ctx.Provider value={{ socket, status }}>{children}</Ctx.Provider>;
}

export const useSocket = () => useContext(Ctx);
