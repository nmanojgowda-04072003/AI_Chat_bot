import { pool, tx } from '../../db/pool';
import { AppError } from '../../utils/AppError';
import { AuthUser } from '../../middleware/auth';
import * as convoRepo from '../conversations/conversations.repo';
import { assertCanRead, assertCanWrite, notFound } from '../conversations/conversations.service';
import * as repo from './messages.repo';
import { ListMessagesQuery, SendMessageInput } from './messages.schema';

export async function send(user: AuthUser, input: SendMessageInput) {
  return tx(async (client) => {
    const convo = await convoRepo.lockById(client, input.conversationId); // FOR UPDATE
    if (!convo) throw notFound();
    assertCanWrite(user, convo);
    if (convo.status !== 'OPEN') {
      throw new AppError('CONVERSATION_CLOSED', 409, 'This conversation is closed.');
    }
    const { message, created } = await repo.insertIdempotent(client, {
      conversationId: convo.id,
      senderId: user.id,
      content: input.content,
      clientMessageId: input.clientMessageId,
    });
    if (created) await convoRepo.touchLastMessage(client, convo.id, message.content, user.role);
    return { message, created, conversation: (await convoRepo.getView(client, convo.id))! };
  });
}

export async function list(user: AuthUser, conversationId: string, q: ListMessagesQuery) {
  const convo = await convoRepo.getView(pool, conversationId);
  if (!convo) throw notFound();
  assertCanRead(user, { customer_id: convo.customer.id });
  const client = await pool.connect();
  try {
    return await repo.list(client, conversationId, q);
  } finally {
    client.release();
  }
}
