import { Router } from 'express';
import { validate, valid } from '../../middleware/validate';
import { idParam } from '../conversations/conversations.schema';
import { listMessagesQuery, ListMessagesQuery } from './messages.schema';
import * as service from './messages.service';

export const messagesRouter = Router({ mergeParams: true });

messagesRouter.get('/', validate(idParam, 'params'), validate(listMessagesQuery, 'query'), async (req, res, next) => {
  try {
    const { id } = valid<{ id: string }>(req, 'params');
    res.json({ data: await service.list(req.user!, id, valid<ListMessagesQuery>(req, 'query')) });
  } catch (e) { next(e); }
});
