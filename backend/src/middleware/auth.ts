import { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { pool } from '../db/pool';

export type Role = 'CUSTOMER' | 'AGENT';
export interface AuthUser { id: string; name: string; role: Role }

declare global {
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

export async function verifyToken(token: string): Promise<{ user: AuthUser; exp: number }> {
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
  } catch {
    throw new AppError('UNAUTHENTICATED', 401, 'Please log in again.');
  }
  const { rows } = await pool.query('SELECT id, name, role FROM users WHERE id = $1', [payload.sub]);
  if (!rows[0]) throw new AppError('UNAUTHENTICATED', 401, 'Please log in again.');
  return { user: rows[0] as AuthUser, exp: payload.exp! };
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new AppError('UNAUTHENTICATED', 401, 'Please log in.');
    req.user = (await verifyToken(header.slice(7))).user;
    next();
  } catch (e) {
    next(e);
  }
};

export const requireRole =
  (role: Role): RequestHandler =>
  (req, _res, next) => {
    if (req.user?.role !== role) return next(new AppError('FORBIDDEN', 403, 'You are not allowed to do that.'));
    next();
  };
