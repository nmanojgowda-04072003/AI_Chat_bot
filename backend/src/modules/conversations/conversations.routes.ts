import { Router } from 'express';
import { validate, valid } from '../../middleware/validate';
import { requireRole } from '../../middleware/auth';
import { broadcastConversation, broadcastCreated, broadcastMessage } from '../../realtime/emitter';
import { messagesRouter } from '../messages/messages.routes';
import {
  createConversationSchema, idParam, listConversationsQuery, ListConversationsQuery, statusSchema,
} from './conversations.schema';
import * as service from './conversations.service';

export const conversationsRouter = Router();

conversationsRouter.post('/', requireRole('CUSTOMER'), validate(createConversationSchema), async (req, res, next) => {
  try {
    const result = await service.createWithFirstMessage(req.user!, valid(req, 'body'));
    broadcastCreated(result.conversation); // after commit
    res.status(201).json({ data: result });
  } catch (e) { next(e); }
});

conversationsRouter.get('/', validate(listConversationsQuery, 'query'), async (req, res, next) => {
  try {
    res.json({ data: await service.list(req.user!, valid<ListConversationsQuery>(req, 'query')) });
  } catch (e) { next(e); }
});

conversationsRouter.get('/stats', requireRole('AGENT'), async (req, res, next) => {
  try { res.json({ data: await service.stats(req.user!) }); } catch (e) { next(e); }
});

conversationsRouter.get('/:id', validate(idParam, 'params'), async (req, res, next) => {
  try { res.json({ data: await service.get(req.user!, valid<{ id: string }>(req, 'params').id) }); } catch (e) { next(e); }
});

type Action = (user: any, id: string) => Promise<{ conversation: any; message: any }>;
function action(path: string, fn: Action) {
  conversationsRouter.patch(`/:id/${path}`, requireRole('AGENT'), validate(idParam, 'params'), async (req, res, next) => {
    try {
      const { conversation, message } = await fn(req.user!, valid<{ id: string }>(req, 'params').id);
      broadcastMessage(message);
      broadcastConversation(conversation);
      res.json({ data: { conversation } });
    } catch (e) { next(e); }
  });
}
action('assign', service.assign);
action('unassign', service.unassign);

conversationsRouter.patch('/:id/status', requireRole('AGENT'), validate(idParam, 'params'), validate(statusSchema), async (req, res, next) => {
  try {
    const { status } = valid<{ status: 'OPEN' | 'CLOSED' }>(req, 'body');
    const { conversation, message } = await service.setStatus(req.user!, valid<{ id: string }>(req, 'params').id, status);
    broadcastMessage(message);
    broadcastConversation(conversation);
    res.json({ data: { conversation } });
  } catch (e) { next(e); }
});

conversationsRouter.use('/:id/messages', messagesRouter);
