import { pool } from '../../db/pool';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { AuthUser } from '../../middleware/auth';
import { logger } from '../../utils/logger';
import * as convoRepo from '../conversations/conversations.repo';
import { notFound } from '../conversations/conversations.service';
import * as messageRepo from '../messages/messages.repo';
import { AnthropicProvider } from './anthropic.provider';
import { MockAiProvider } from './mock.provider';
import { AiProvider } from './provider';
import { buildConversation, SYSTEM_PROMPT, validateSuggestion } from './prompt';

let provider: AiProvider | null = null;
export const setProvider = (p: AiProvider | null) => { provider = p; };
function getProvider(): AiProvider {
  if (!provider) {
    provider =
      env.AI_PROVIDER === 'anthropic'
        ? new AnthropicProvider(env.AI_API_KEY!, env.AI_MODEL, env.AI_TIMEOUT_MS)
        : new MockAiProvider();
  }
  return provider;
}

export async function suggestReply(user: AuthUser, conversationId: string) {
  const convo = await convoRepo.getView(pool, conversationId);
  if (!convo) throw notFound();
  if (convo.assignedAgent?.id !== user.id) throw new AppError('FORBIDDEN', 403, 'Only the assigned agent can use AI.');
  if (convo.status !== 'OPEN') throw new AppError('CONVERSATION_CLOSED', 409, 'This conversation is closed.');

  const client = await pool.connect();
  let messages;
  try {
    messages = await messageRepo.lastTextMessages(client, conversationId, env.AI_CONTEXT_MESSAGES);
  } finally {
    client.release();
  }
  if (!messages.length) throw new AppError('AI_BAD_RESPONSE', 502, 'Nothing to reply to yet.');

  const started = Date.now();
  try {
    const raw = await Promise.race([
      getProvider().suggestReply({ system: SYSTEM_PROMPT, conversation: buildConversation(messages) }),
      new Promise<never>((_, rej) =>
        setTimeout(() => rej(new AppError('AI_TIMEOUT', 504, 'The AI took too long. Try again.')), env.AI_TIMEOUT_MS),
      ),
    ]);
    const suggestion = validateSuggestion(raw);
    if (!suggestion) throw new AppError('AI_BAD_RESPONSE', 502, 'AI suggestions are temporarily unavailable. You can continue responding manually.');
    logger.info({ conversationId, latencyMs: Date.now() - started, ok: true }, 'ai suggestion');
    return { suggestion, basedOnSeq: messages[messages.length - 1].seq };
  } catch (e) {
    logger.info({ conversationId, latencyMs: Date.now() - started, ok: false }, 'ai suggestion');
    throw e instanceof AppError ? e : new AppError('AI_UNAVAILABLE', 503, 'AI suggestions are temporarily unavailable. You can continue responding manually.');
  }
}
