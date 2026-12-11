import { Router } from 'express';
import { validate, valid } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimit';
import { loginSchema, registerSchema } from './auth.schema';
import * as service from './auth.service';

export const authRouter = Router();

authRouter.post('/register', authLimiter, validate(registerSchema), async (req, res, next) => {
  try {
    res.status(201).json({ data: await service.register(valid(req, 'body')) });
  } catch (e) { next(e); }
});
authRouter.post('/login', authLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    res.json({ data: await service.login(valid(req, 'body')) });
  } catch (e) { next(e); }
});
authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    res.json({ data: await service.me(req.user!.id) });
  } catch (e) { next(e); }
});
