import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { env } from '../config/env';
import { verifyToken } from '../middleware/auth';
import { registerHandlers } from './handlers';
import { setIo } from './emitter';

export function createSocketServer(http: HttpServer) {
  const io = new Server(http, { cors: { origin: env.FRONTEND_ORIGIN } });
  setIo(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string') throw new Error('no token');
      const { user, exp } = await verifyToken(token);
      socket.data.user = user;
      socket.data.exp = exp;
      next();
    } catch {
      next(new Error('UNAUTHENTICATED'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    if (user.role === 'AGENT') socket.join('agents');
    // a socket cannot outlive its login
    const ms = Math.min(socket.data.exp * 1000 - Date.now(), 2 ** 31 - 1);
    const timer = setTimeout(() => socket.disconnect(true), Math.max(ms, 0));
    socket.on('disconnect', () => clearTimeout(timer));
    registerHandlers(io, socket);
  });
  return io;
}
