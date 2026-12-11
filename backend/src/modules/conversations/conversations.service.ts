import { PoolClient } from 'pg';
import { pool, tx } from '../../db/pool';
import { AppError } from '../../utils/AppError';
import { AuthUser } from '../../middleware/auth';
import * as repo from './conversations.repo';
import * as messageRepo from '../messages/messages.repo';
import { ListConversationsQuery } from './conversations.schema';

type Locked = NonNullable<Awaited<ReturnType<typeof repo.lockById>>>;

export const notFound = () => new AppError('NOT_FOUND', 404, 'Conversation not found.');

/** Read access: owner customer, or any agent. Customers get 404 for others' conversations. */
export function assertCanRead(user: AuthUser, convo: { customer_id: string }) {
  if (user.role === 'CUSTOMER' && convo.customer_id !== user.id) throw notFound();
}

/** Write access: owner customer, or the assigned agent. */
export function assertCanWrite(user: AuthUser, convo: Locked) {
  if (user.role === 'CUSTOMER') {
    if (convo.customer_id !== user.id) throw notFound();
    return;
  }
  if (convo.assigned_agent_id !== user.id) {
    throw new AppError('FORBIDDEN', 403, 'Take this conversation to reply.');
  }
}

function assertAssignedAgent(user: AuthUser, convo: Locked) {
  if (user.role !== 'AGENT' || convo.assigned_agent_id !== user.id) {
    throw new AppError('FORBIDDEN', 403, 'Only the assigned agent can do that.');
  }
}

export async function createWithFirstMessage(user: AuthUser, input: { content: string; clientMessageId: string }) {
  try {
    return await tx(async (c) => {
      const id = await repo.insert(c, user.id);
      const { message } = await messageRepo.insertIdempotent(c, {
        conversationId: id,
        senderId: user.id,
        content: input.content,
        clientMessageId: input.clientMessageId,
      });
      await repo.touchLastMessage(c, id, message.content, 'CUSTOMER');
      return { conversation: (await repo.getView(c, id))!, message };
    });
  } catch (e: any) {
    if (e.code === '23505' && e.constraint === 'one_open_conversation_per_customer') {
      const existingId = await repo.findOpenIdForCustomer(pool, user.id);
      throw new AppError('OPEN_CONVERSATION_EXISTS', 409, 'You already have an open conversation.', { conversationId: existingId });
    }
    throw e;
  }
}

export async function list(user: AuthUser, q: ListConversationsQuery) {
  const { items, total } = await repo.list({
    userId: user.id,
    role: user.role,
    status: q.status,
    filter: q.filter,
    page: q.page,
    pageSize: q.pageSize,
  });
  return { items, page: q.page, pageSize: q.pageSize, total };
}

export const stats = (user: AuthUser) => repo.stats(user.id);

export async function get(user: AuthUser, id: string) {
  const view = await repo.getView(pool, id);
  if (!view) throw notFound();
  assertCanRead(user, { customer_id: view.customer.id });
  return { conversation: view };
}

export async function assign(user: AuthUser, id: string) {
  return tx(async (c) => {
    const ok = await repo.assignAtomic(c, id, user.id);
    if (!ok) {
      const existing = await repo.getView(c, id);
      if (!existing) throw notFound();
      if (existing.status === 'CLOSED') throw new AppError('CONVERSATION_CLOSED', 409, 'This conversation is closed.');
      throw new AppError('ALREADY_ASSIGNED', 409, 'Another agent already took this conversation.');
    }
    const message = await messageRepo.insertSystem(c, id, `${user.name} joined the conversation`);
    return { conversation: (await repo.getView(c, id))!, message };
  });
}

async function lockOrFail(c: PoolClient, id: string) {
  const convo = await repo.lockById(c, id);
  if (!convo) throw notFound();
  return convo;
}

export async function unassign(user: AuthUser, id: string) {
  return tx(async (c) => {
    const convo = await lockOrFail(c, id);
    assertAssignedAgent(user, convo);
    await repo.unassign(c, id);
    const message = await messageRepo.insertSystem(c, id, `${user.name} left the conversation`);
    return { conversation: (await repo.getView(c, id))!, message };
  });
}

export async function setStatus(user: AuthUser, id: string, status: 'OPEN' | 'CLOSED') {
  try {
    return await tx(async (c) => {
      const convo = await lockOrFail(c, id);
      assertAssignedAgent(user, convo);
      if (convo.status === status) {
        throw new AppError('CONVERSATION_CLOSED', 409, status === 'CLOSED' ? 'Already closed.' : 'Already open.');
      }
      await repo.setStatus(c, id, status);
      const message = await messageRepo.insertSystem(
        c,
        id,
        status === 'CLOSED' ? 'Conversation closed' : 'Conversation reopened',
      );
      return { conversation: (await repo.getView(c, id))!, message };
    });
  } catch (e: any) {
    if (e.code === '23505' && e.constraint === 'one_open_conversation_per_customer') {
      throw new AppError(
        'OPEN_CONVERSATION_EXISTS',
        409,
        'The customer already started another conversation, so this one cannot be reopened.',
      );
    }
    throw e;
  }
}
