import { z } from 'zod';
import { content } from '../messages/messages.schema';

export const idParam = z.object({ id: z.string().uuid() });
export const createConversationSchema = z.object({ content, clientMessageId: z.string().uuid() });
export const listConversationsQuery = z.object({
  status: z.enum(['OPEN', 'CLOSED']).optional(),
  filter: z.enum(['all', 'unassigned', 'mine']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListConversationsQuery = z.infer<typeof listConversationsQuery>;
export const statusSchema = z.object({ status: z.enum(['OPEN', 'CLOSED']) });
