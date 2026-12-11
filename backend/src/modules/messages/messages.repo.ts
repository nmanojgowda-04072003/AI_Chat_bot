import { PoolClient } from 'pg';

export interface MessageDto {
  id: string;
  seq: number;
  conversationId: string;
  type: 'TEXT' | 'SYSTEM';
  content: string;
  sender: { id: string; name: string; role: string } | null;
  clientMessageId: string | null;
  createdAt: string;
}

const SELECT = `
  SELECT m.seq, m.id, m.conversation_id, m.type, m.content, m.client_message_id, m.created_at,
         u.id AS sender_id, u.name AS sender_name, u.role AS sender_role
  FROM messages m LEFT JOIN users u ON u.id = m.sender_id`;

export function toDto(r: any): MessageDto {
  return {
    id: r.id,
    seq: Number(r.seq),
    conversationId: r.conversation_id,
    type: r.type,
    content: r.content,
    sender: r.sender_id ? { id: r.sender_id, name: r.sender_name, role: r.sender_role } : null,
    clientMessageId: r.client_message_id,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

async function getById(c: PoolClient, id: string) {
  const { rows } = await c.query(`${SELECT} WHERE m.id = $1`, [id]);
  return toDto(rows[0]);
}

export async function insertIdempotent(
  c: PoolClient,
  m: { conversationId: string; senderId: string; content: string; clientMessageId: string },
) {
  const ins = await c.query(
    `INSERT INTO messages (conversation_id, sender_id, content, client_message_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (sender_id, client_message_id) WHERE client_message_id IS NOT NULL
     DO NOTHING RETURNING id`,
    [m.conversationId, m.senderId, m.content, m.clientMessageId],
  );
  if (ins.rows[0]) return { message: await getById(c, ins.rows[0].id), created: true };
  const { rows } = await c.query(`${SELECT} WHERE m.sender_id = $1 AND m.client_message_id = $2`, [
    m.senderId,
    m.clientMessageId,
  ]);
  return { message: toDto(rows[0]), created: false };
}

export async function insertSystem(c: PoolClient, conversationId: string, content: string) {
  const { rows } = await c.query(
    `INSERT INTO messages (conversation_id, type, content) VALUES ($1, 'SYSTEM', $2) RETURNING id`,
    [conversationId, content],
  );
  return getById(c, rows[0].id);
}

export async function list(
  c: PoolClient,
  conversationId: string,
  q: { limit: number; before?: number; after?: number },
) {
  const params: unknown[] = [conversationId];
  let where = 'm.conversation_id = $1';
  let order = 'DESC';
  if (q.after !== undefined) {
    params.push(q.after);
    where += ` AND m.seq > $${params.length}`;
    order = 'ASC';
  } else if (q.before !== undefined) {
    params.push(q.before);
    where += ` AND m.seq < $${params.length}`;
  }
  params.push(q.limit + 1);
  const { rows } = await c.query(`${SELECT} WHERE ${where} ORDER BY m.seq ${order} LIMIT $${params.length}`, params);
  const hasMore = rows.length > q.limit;
  const items = rows.slice(0, q.limit).map(toDto);
  if (order === 'DESC') items.reverse();
  return { items, hasMore };
}

export async function lastTextMessages(c: PoolClient, conversationId: string, n: number) {
  const { rows } = await c.query(
    `${SELECT} WHERE m.conversation_id = $1 AND m.type = 'TEXT' ORDER BY m.seq DESC LIMIT $2`,
    [conversationId, n],
  );
  return rows.map(toDto).reverse();
}
