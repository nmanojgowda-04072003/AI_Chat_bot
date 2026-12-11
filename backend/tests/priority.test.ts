import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { pool } from '../src/db/pool';
import { setProvider } from '../src/modules/ai/ai.service';
import {
  ask, authed, connect, mkUser, openConversation, resetDb, startServer, takeConversation, wait, TestUser,
} from './helpers';

let srv: Awaited<ReturnType<typeof startServer>>;
let alice: TestUser, bob: TestUser, asha: TestUser, ravi: TestUser; // alice/bob customers, asha/ravi agents

beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.close(); await pool.end(); });
beforeEach(async () => {
  setProvider(null);
  await resetDb();
  alice = await mkUser('CUSTOMER', 'Alice');
  bob = await mkUser('CUSTOMER', 'Bob');
  asha = await mkUser('AGENT', 'Asha');
  ravi = await mkUser('AGENT', 'Ravi');
});

const send = (s: any, conversationId: string, content = 'hi', clientMessageId: string = randomUUID()) =>
  ask(s, 'message:send', { conversationId, clientMessageId, content });

describe('1. customers cannot touch other customers conversations', () => {
  it('REST returns 404 and sockets refuse join and send', async () => {
    const c = await openConversation(srv.app, alice);
    expect((await authed(srv.app, bob).get(`/api/conversations/${c.id}`)).status).toBe(404);
    expect((await authed(srv.app, bob).get(`/api/conversations/${c.id}/messages`)).status).toBe(404);
    const s = await connect(srv.url, bob.token);
    expect((await ask(s, 'conversation:join', { conversationId: c.id })).ok).toBe(false);
    const ack = await send(s, c.id);
    expect(ack.ok).toBe(false);
    s.close();
  });
});

describe('2. an unassigned agent cannot write', () => {
  it('cannot send, close or use AI', async () => {
    const c = await openConversation(srv.app, alice);
    await takeConversation(srv.app, asha, c.id);
    const s = await connect(srv.url, ravi.token);
    expect((await send(s, c.id)).ok).toBe(false);
    expect((await authed(srv.app, ravi).patch(`/api/conversations/${c.id}/status`).send({ status: 'CLOSED' })).status).toBe(403);
    expect((await authed(srv.app, ravi).post('/api/ai/suggest-reply').send({ conversationId: c.id })).status).toBe(403);
    s.close();
  });
});

describe('3. taking is atomic', () => {
  it('exactly one of two simultaneous takes wins; the other gets 409', async () => {
    const c = await openConversation(srv.app, alice);
    const [a, b] = await Promise.all([takeConversation(srv.app, asha, c.id), takeConversation(srv.app, ravi, c.id)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect(loser.body.error.code).toBe('ALREADY_ASSIGNED');
  });
});

describe('4. closed conversations accept no messages', () => {
  it('sending after close fails', async () => {
    const c = await openConversation(srv.app, alice);
    await takeConversation(srv.app, asha, c.id);
    await authed(srv.app, asha).patch(`/api/conversations/${c.id}/status`).send({ status: 'CLOSED' });
    const s = await connect(srv.url, alice.token);
    const ack = await send(s, c.id);
    expect(ack).toMatchObject({ ok: false, code: 'CONVERSATION_CLOSED' });
    s.close();
  });

  it('a close racing with sends never leaves a message after the close', async () => {
    const c = await openConversation(srv.app, alice);
    await takeConversation(srv.app, asha, c.id);
    const s = await connect(srv.url, alice.token);
    await ask(s, 'conversation:join', { conversationId: c.id });
    const sends = Array.from({ length: 8 }, (_, i) => send(s, c.id, `race ${i}`));
    const close = authed(srv.app, asha).patch(`/api/conversations/${c.id}/status`).send({ status: 'CLOSED' });
    await Promise.all([...sends, close]);
    const { rows } = await pool.query(
      `SELECT type, content, seq FROM messages WHERE conversation_id = $1 ORDER BY seq`, [c.id]);
    const closeIdx = rows.findIndex((r) => r.type === 'SYSTEM' && /closed/i.test(r.content));
    expect(closeIdx).toBeGreaterThan(-1);
    expect(rows.slice(closeIdx + 1)).toHaveLength(0);
    s.close();
  });
});

describe('5. idempotent send', () => {
  it('same clientMessageId twice stores one message and broadcasts once', async () => {
    const c = await openConversation(srv.app, alice);
    await takeConversation(srv.app, asha, c.id);
    const sender = await connect(srv.url, alice.token);
    const watcher = await connect(srv.url, asha.token);
    await ask(sender, 'conversation:join', { conversationId: c.id });
    await ask(watcher, 'conversation:join', { conversationId: c.id });
    let received = 0;
    watcher.on('message:new', ({ message }: any) => { if (message.content === 'once') received++; });
    const id = randomUUID();
    const [a1, a2] = [await send(sender, c.id, 'once', id), await send(sender, c.id, 'once', id)];
    await wait(200);
    expect(a1.ok && a2.ok).toBe(true);
    expect(a1.message.id).toBe(a2.message.id);
    expect(received).toBe(1);
    const { rows } = await pool.query(`SELECT 1 FROM messages WHERE content = 'once'`);
    expect(rows).toHaveLength(1);
    sender.close(); watcher.close();
  });
});

describe('6. one open conversation per customer', () => {
  it('rejects a second open conversation with 409 and the existing id', async () => {
    const c = await openConversation(srv.app, alice);
    const res = await authed(srv.app, alice).post('/api/conversations').send({ content: 'again', clientMessageId: randomUUID() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OPEN_CONVERSATION_EXISTS');
    expect(res.body.error.details.conversationId).toBe(c.id);
  });
});

describe('7. recovery after a disconnect', () => {
  it('after=<seq> returns exactly the missed messages in order', async () => {
    const c = await openConversation(srv.app, alice);
    await takeConversation(srv.app, asha, c.id);
    const agent = await connect(srv.url, asha.token);
    const before = await authed(srv.app, alice).get(`/api/conversations/${c.id}/messages`);
    const lastSeq = Number(before.body.data.items.at(-1).seq);
    for (const t of ['m1', 'm2', 'm3']) await send(agent, c.id, t);
    const res = await authed(srv.app, alice).get(`/api/conversations/${c.id}/messages?after=${lastSeq}`);
    expect(res.body.data.items.map((m: any) => m.content)).toEqual(['m1', 'm2', 'm3']);
    const seqs = res.body.data.items.map((m: any) => Number(m.seq));
    expect(seqs).toEqual([...seqs].sort((x, y) => x - y));
    agent.close();
  });
});

describe('8. room isolation', () => {
  it('a message in one conversation never reaches another room', async () => {
    const c1 = await openConversation(srv.app, alice);
    const c2 = await openConversation(srv.app, bob);
    await takeConversation(srv.app, asha, c1.id);
    const a = await connect(srv.url, alice.token);
    const b = await connect(srv.url, bob.token);
    await ask(a, 'conversation:join', { conversationId: c1.id });
    await ask(b, 'conversation:join', { conversationId: c2.id });
    const bobGot: string[] = [];
    b.on('message:new', ({ message }: any) => bobGot.push(message.content));
    await send(a, c1.id, 'secret for c1');
    await wait(200);
    expect(bobGot).not.toContain('secret for c1');
    a.close(); b.close();
  });
});

describe('9. invalid and expired tokens', () => {
  it('are rejected on REST and on the socket handshake', async () => {
    const expired = jwt.sign({ sub: alice.id, role: 'CUSTOMER' }, process.env.JWT_SECRET!, { expiresIn: -10 });
    for (const t of [expired, 'garbage']) {
      const res = await request(srv.app).get('/api/auth/me').set('Authorization', `Bearer ${t}`);
      expect(res.status).toBe(401);
      await expect(connect(srv.url, t)).rejects.toThrow('UNAUTHENTICATED');
    }
    expect((await request(srv.app).get('/api/auth/me')).status).toBe(401);
  });
});

describe('10. AI failures never affect chat', () => {
  async function setup() {
    const c = await openConversation(srv.app, alice, 'Where is my order?');
    await takeConversation(srv.app, asha, c.id);
    return c;
  }
  const suggest = (id: string) => authed(srv.app, asha).post('/api/ai/suggest-reply').send({ conversationId: id });

  it('works with the mock provider', async () => {
    const c = await setup();
    const res = await suggest(c.id);
    expect(res.status).toBe(200);
    expect(res.body.data.suggestion.length).toBeGreaterThan(0);
  });

  it('provider error -> 503 AI_UNAVAILABLE and chat still works', async () => {
    const c = await setup();
    setProvider({ suggestReply: async () => { throw new Error('boom'); } });
    const res = await suggest(c.id);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    const s = await connect(srv.url, asha.token);
    expect((await send(s, c.id, 'manual reply')).ok).toBe(true);
    s.close();
  });

  it('slow provider -> 504 AI_TIMEOUT', async () => {
    const c = await setup();
    setProvider({ suggestReply: () => new Promise((r) => setTimeout(() => r('late'), 2000)) });
    const res = await suggest(c.id);
    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe('AI_TIMEOUT');
  });

  it('empty output -> 502 AI_BAD_RESPONSE', async () => {
    const c = await setup();
    setProvider({ suggestReply: async () => '   ' });
    const res = await suggest(c.id);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_BAD_RESPONSE');
  });
});
