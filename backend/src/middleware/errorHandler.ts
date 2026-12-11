import { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { env } from '../config/env';

export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    return new AppError('VALIDATION_ERROR', 400, 'Some fields are invalid.', {
      fields: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  const e = err as { type?: string };
  if (e?.type === 'entity.too.large') return new AppError('VALIDATION_ERROR', 400, 'Request body is too large.');
  if (e?.type === 'entity.parse.failed') return new AppError('VALIDATION_ERROR', 400, 'Invalid JSON.');
  logger.error({ err }, 'unexpected error');
  return new AppError('INTERNAL', 500, 'Something went wrong.');
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const e = normalizeError(err);
  const body: { code: string; message: string; details?: unknown; stack?: string } = {
    code: e.code,
    message: e.message,
  };
  if (e.details !== undefined) body.details = e.details;
  if (env.NODE_ENV === 'development' && e.code === 'INTERNAL' && err instanceof Error) body.stack = err.stack;
  res.status(e.status).json({ error: body });
};

export function toSocketError(err: unknown) {
  const e = normalizeError(err);
  return { ok: false as const, code: e.code, message: e.message };
}
