import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { pool } from '../../db/pool';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';

const COST = env.NODE_ENV === 'test' ? 4 : 12;
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', COST);

// failed logins per email: 5 per 15 minutes (in memory)
const failures = new Map<string, { count: number; resetAt: number }>();
const WINDOW = 15 * 60_000;
const MAX_FAILS = 5;

function checkFailures(email: string) {
  const f = failures.get(email);
  if (f && f.resetAt > Date.now() && f.count >= MAX_FAILS) {
    throw new AppError('RATE_LIMITED', 429, 'Too many failed attempts. Try again later.');
  }
}
function recordFailure(email: string) {
  const f = failures.get(email);
  if (!f || f.resetAt <= Date.now()) failures.set(email, { count: 1, resetAt: Date.now() + WINDOW });
  else f.count++;
}
export function resetLoginFailures() { failures.clear(); }

function publicUser(r: any) {
  return { id: r.id, name: r.name, email: r.email, role: r.role };
}
function sign(user: { id: string; role: string }) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions);
}

export async function register(input: { name: string; email: string; password: string }) {
  const hash = await bcrypt.hash(input.password, COST);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'CUSTOMER') RETURNING id, name, email, role`,
      [input.name, input.email, hash],
    );
    return { user: publicUser(rows[0]), token: sign(rows[0]) };
  } catch (e: any) {
    if (e.code === '23505') throw new AppError('EMAIL_TAKEN', 409, 'An account with this email already exists.');
    throw e;
  }
}

export async function login(input: { email: string; password: string }) {
  const key = input.email.toLowerCase();
  checkFailures(key);
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [input.email]);
  const user = rows[0];
  const ok = await bcrypt.compare(input.password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) {
    recordFailure(key);
    throw new AppError('INVALID_CREDENTIALS', 401, 'Incorrect email or password.');
  }
  failures.delete(key);
  return { user: publicUser(user), token: sign(user) };
}

export async function me(userId: string) {
  const { rows } = await pool.query('SELECT id, name, email, role FROM users WHERE id = $1', [userId]);
  if (!rows[0]) throw new AppError('UNAUTHENTICATED', 401, 'Please log in again.');
  return { user: rows[0] };
}
