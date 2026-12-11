import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { pool } from '../db/pool';
import { AuthUser } from '../middleware/auth';
import { toSocketError } from '../middleware/errorHandler';
import { AppError } from '../utils/AppError';
import * as convoRepo from '../modules/conversations/conversations.repo';
import { assertCanRead, notFound } from '../modules/conversations/conversations.service';
import * as messageService from '../modules/messages/messages.service';
import { sendMessageSchema } from '../modules/messages/messages.schema';
import { broadcastMessage, room } from './emitter';

const convoPayload = z.object({ conversationId: z.string().uuid() });
type Ack = (r: unknown) => void;
const safeAck = (ack: unknown): Ack => (typeof ack === 'function' ? (ack as Ack) : () => {});

const SEND_LIMIT = 20;
const SEND_WINDOW_MS = 10_000;

export function registerHandlers(_io: Server, socket: Socket) {
  const user = socket.data.user as AuthUser;
  let sendTimes: number[] = [];

  socket.on('conversation:join', async (raw: unknown, ackFn: unknown) => {
    const ack = safeAck(ackFn);
    try {
      const { conversationId } = convoPayload.parse(raw);
      const convo = await convoRepo.getView(pool, conversationId);
      if (!convo) throw notFound();
      assertCanRead(user, { customer_id: convo.customer.id });
      await socket.join(room(conversationId));
      ack({ ok: true });
    } catch (err) {
      ack(toSocketError(err));
    }
  });

  socket.on('conversation:leave', (raw: unknown) => {
    const p = convoPayload.safeParse(raw);
    if (p.success) socket.leave(room(p.data.conversationId));
  });

  socket.on('message:send', async (raw: unknown, ackFn: unknown) => {
    const ack = safeAck(ackFn);
    try {
      const now = Date.now();
      sendTimes = sendTimes.filter((t) => now - t < SEND_WINDOW_MS);
      if (sendTimes.length >= SEND_LIMIT) throw new AppError('RATE_LIMITED', 429, 'You are sending messages too fast.');
      sendTimes.push(now);

      const input = sendMessageSchema.parse(raw);
      const result = await messageService.send(user, input);
      if (result.created) broadcastMessage(result.message, result.conversation); // after commit
      ack({ ok: true, message: result.message });
    } catch (err) {
      ack(toSocketError(err));
    }
  });

  const typing = (isTyping: boolean) => (raw: unknown) => {
    const p = convoPayload.safeParse(raw);
    if (!p.success) return;
    const r = room(p.data.conversationId);
    if (!socket.rooms.has(r)) return;
    // Agents who are not assigned are read-only viewers; the server cannot cheaply know
    // assignment here, so the join check + client UI keep viewers from typing. Enforce for agents:
    convoRepo.getView(pool, p.data.conversationId).then((c) => {
      if (!c) return;
      if (user.role === 'AGENT' && c.assignedAgent?.id !== user.id) return;
      socket.to(r).emit('typing:update', { conversationId: c.id, userId: user.id, name: user.name, isTyping });
    }).catch(() => {});
  };
  socket.on('typing:start', typing(true));
  socket.on('typing:stop', typing(false));
}
