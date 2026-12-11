import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middleware/auth';
import { aiLimiter } from '../../middleware/rateLimit';
import { validate, valid } from '../../middleware/validate';
import * as service from './ai.service';

export const aiRouter = Router();
const schema = z.object({ conversationId: z.string().uuid() });

aiRouter.post('/suggest-reply', requireRole('AGENT'), aiLimiter, validate(schema), async (req, res, next) => {
  try {
    res.json({ data: await service.suggestReply(req.user!, valid<{ conversationId: string }>(req, 'body').conversationId) });
  } catch (e) { next(e); }
});
