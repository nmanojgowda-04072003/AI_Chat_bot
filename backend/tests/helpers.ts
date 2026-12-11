import http from 'http';
import type { AddressInfo } from 'net';
import jwt from 'jsonwebtoken';
import { io as ioClient, Socket } from 'socket.io-client';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { createApp } from '../src/app';
import { createSocketServer } from '../src/realtime/socket';
import { pool } from '../src/db/pool';

export interface TestUser { id: string; name: string; role: 'CUSTOMER' | 'AGENT'; token: string }

export async function resetDb() {
  await pool.query('TRUNCATE messages, conversations, users RESTART IDENTITY CASCADE');
}

export async function mkUser(role: 'CUSTOMER' | 'AGENT', name: string): Promise<TestUser> {
  const email = `${name.toLowerCase()}-${randomUUID().slice(0, 6)}@test.com`;
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, 'x', $3) RETURNING id`,
    [name, email, role],
  );
  const token = jwt.sign({ sub: rows[0].id, role }, process.env.JWT_SECRET!, { expiresIn: '1h' });
  return { id: rows[0].id, name, role, token };
}

export function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  const io = createSocketServer(server);
  return new Promise<{ app: typeof app; url: string; close: () => Promise<void> }>((resolve) => {
    server.listen(0, () => {
      const url = `http://localhost:${(server.address() as AddressInfo).port}`;
      resolve({
        app, url,
        close: () => new Promise<void>((r) => { io.close(); server.close(() => r()); }),
      });
    });
  });
}

export const authed = (app: any, u: TestUser) => ({
  get: (p: string) => request(app).get(p).set('Authorization', `Bearer ${u.token}`),
  post: (p: string) => request(app).post(p).set('Authorization', `Bearer ${u.token}`),
  patch: (p: string) => request(app).patch(p).set('Authorization', `Bearer ${u.token}`),
});

export function connect(url: string, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(url, { auth: { token }, reconnection: false, transports: ['websocket'] });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

export const ask = <T = any>(s: Socket, event: string, payload: unknown) =>
  new Promise<T>((resolve) => s.emit(event, payload, resolve));

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Customer opens a conversation (REST) and returns it. */
export async function openConversation(app: any, customer: TestUser, text = 'Hello, I need help') {
  const res = await authed(app, customer).post('/api/conversations').send({ content: text, clientMessageId: randomUUID() });
  return res.body.data.conversation as { id: string };
}

export async function takeConversation(app: any, agent: TestUser, id: string) {
  return authed(app, agent).patch(`/api/conversations/${id}/assign`);
}
