import { z } from 'zod';

export const content = z.string().trim().min(1).max(2000);
export const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  clientMessageId: z.string().uuid(),
  content,
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const listMessagesQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(30),
    before: z.coerce.number().int().positive().optional(),
    after: z.coerce.number().int().min(0).optional(),
  })
  .refine((q) => !(q.before !== undefined && q.after !== undefined), 'Use either before or after, not both');
export type ListMessagesQuery = z.infer<typeof listMessagesQuery>;
