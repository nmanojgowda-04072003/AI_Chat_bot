import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { randomUUID } from 'crypto';
import { env } from './config/env';
import { pool } from './db/pool';
import { logger } from './utils/logger';
import { errorHandler } from './middleware/errorHandler';
import { requireAuth } from './middleware/auth';
import { apiLimiter } from './middleware/rateLimit';
import { authRouter } from './modules/auth/auth.routes';
import { conversationsRouter } from './modules/conversations/conversations.routes';
import { aiRouter } from './modules/ai/ai.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  }));
  app.use(cors({ origin: env.FRONTEND_ORIGIN }));
  app.use(pinoHttp({
    logger,
    genReqId: () => randomUUID(),
    serializers: { req: (r) => ({ id: r.id, method: r.method, url: r.url?.split('?')[0] }) },
  }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', db: 'up' });
    } catch {
      res.status(503).json({ status: 'error', db: 'down' });
    }
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api/conversations', requireAuth, conversationsRouter);
  app.use('/api/ai', requireAuth, aiRouter);
  app.use('/api', (_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } }));
  app.use(errorHandler);
  return app;
}
