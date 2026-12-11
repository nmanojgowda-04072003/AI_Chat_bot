import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const make = (windowMs: number, limit: number, keyGenerator?: (req: any) => string) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    ...(keyGenerator ? { keyGenerator, validate: false } : {}),
    handler: (_req, res) =>
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment.' } }),
  });

export const apiLimiter = make(60_000, 100);
export const authLimiter = make(15 * 60_000, 10);
export const aiLimiter = make(60_000, 10, (req) => req.user?.id ?? 'anon');
