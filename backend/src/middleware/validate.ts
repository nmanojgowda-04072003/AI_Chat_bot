import { RequestHandler } from 'express';
import { ZodTypeAny } from 'zod';

export const validate =
  (schema: ZodTypeAny, source: 'body' | 'query' | 'params' = 'body'): RequestHandler =>
  (req, _res, next) => {
    try {
      const parsed = schema.parse(req[source]);
      // Express 5 makes req.query a getter; store parsed result separately.
      (req as any).valid = { ...((req as any).valid ?? {}), [source]: parsed };
      next();
    } catch (e) {
      next(e);
    }
  };

export const valid = <T>(req: any, source: 'body' | 'query' | 'params'): T => req.valid[source] as T;
