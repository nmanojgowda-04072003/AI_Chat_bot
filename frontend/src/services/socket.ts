import { io, Socket } from 'socket.io-client';
import { API_URL } from './apiClient';

export const createSocket = (token: string): Socket =>
  io(API_URL, { auth: { token }, reconnection: true, reconnectionDelayMax: 5000 });
