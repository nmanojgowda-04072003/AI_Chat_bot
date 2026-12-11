import { PoolClient } from 'pg';
import { pool } from '../../db/pool';

export interface ConversationDto {
  id: string;
  status: 'OPEN' | 'CLOSED';
  customer: { id: string; name: string };
  assignedAgent: { id: string; name: string } | null;
  lastMessagePreview: string;
  lastMessageAt: string;
  lastSenderRole: 'CUSTOMER' | 'AGENT' | null;
  createdAt: string;
  closedAt: string | null;
}

const VIEW = `
  SELECT c.*, cu.name AS customer_name, a.name AS agent_name
  FROM conversations c
  JOIN users cu ON cu.id = c.customer_id
  LEFT JOIN users a ON a.id = c.assigned_agent_id`;

export function toDto(r: any): ConversationDto {
  return {
    id: r.id,
    status: r.status,
    customer: { id: r.customer_id, name: r.customer_name },
    assignedAgent: r.assigned_agent_id ? { id: r.assigned_agent_id, name: r.agent_name } : null,
    lastMessagePreview: r.last_message_preview,
    lastMessageAt: new Date(r.last_message_at).toISOString(),
    lastSenderRole: r.last_sender_role,
    createdAt: new Date(r.created_at).toISOString(),
    closedAt: r.closed_at ? new Date(r.closed_at).toISOString() : null,
  };
}

type Q = Pick<PoolClient, 'query'>;

export async function getView(c: Q, id: string): Promise<ConversationDto | null> {
  const { rows } = await c.query(`${VIEW} WHERE c.id = $1`, [id]);
  return rows[0] ? toDto(rows[0]) : null;
}

export async function lockById(c: PoolClient, id: string) {
  const { rows } = await c.query('SELECT * FROM conversations WHERE id = $1 FOR UPDATE', [id]);
  return rows[0] as
    | { id: string; customer_id: string; assigned_agent_id: string | null; status: 'OPEN' | 'CLOSED' }
    | undefined;
}

export async function insert(c: PoolClient, customerId: string) {
  const { rows } = await c.query('INSERT INTO conversations (customer_id) VALUES ($1) RETURNING id', [customerId]);
  return rows[0].id as string;
}

export async function findOpenIdForCustomer(c: Q, customerId: string) {
  const { rows } = await c.query(`SELECT id FROM conversations WHERE customer_id = $1 AND status = 'OPEN'`, [customerId]);
  return rows[0]?.id as string | undefined;
}

export async function touchLastMessage(c: PoolClient, id: string, content: string, role: string) {
  await c.query(
    `UPDATE conversations SET last_message_at = now(), last_message_preview = left($2, 120),
       last_sender_role = $3, updated_at = now() WHERE id = $1`,
    [id, content, role],
  );
}

/** Atomic take: zero rows means someone else won, or it is closed. */
export async function assignAtomic(c: PoolClient, id: string, agentId: string) {
  const { rowCount } = await c.query(
    `UPDATE conversations SET assigned_agent_id = $1, updated_at = now()
     WHERE id = $2 AND assigned_agent_id IS NULL AND status = 'OPEN' RETURNING id`,
    [agentId, id],
  );
  return (rowCount ?? 0) > 0;
}

export async function unassign(c: PoolClient, id: string) {
  await c.query('UPDATE conversations SET assigned_agent_id = NULL, updated_at = now() WHERE id = $1', [id]);
}

export async function setStatus(c: PoolClient, id: string, status: 'OPEN' | 'CLOSED') {
  await c.query(
    `UPDATE conversations SET status = $2, closed_at = CASE WHEN $2 = 'CLOSED' THEN now() ELSE NULL END,
       updated_at = now() WHERE id = $1`,
    [id, status],
  );
}

export async function list(opts: {
  userId: string;
  role: 'CUSTOMER' | 'AGENT';
  status?: string;
  filter: string;
  page: number;
  pageSize: number;
}) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v?: unknown) => {
    if (v !== undefined) params.push(v);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (opts.role === 'CUSTOMER') add('c.customer_id = ?', opts.userId);
  else {
    if (opts.filter === 'unassigned') where.push('c.assigned_agent_id IS NULL');
    if (opts.filter === 'mine') add('c.assigned_agent_id = ?', opts.userId);
  }
  if (opts.status) add('c.status = ?', opts.status);
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = await pool.query(`SELECT count(*)::int AS n FROM conversations c ${w}`, params);
  params.push(opts.pageSize, (opts.page - 1) * opts.pageSize);
  const { rows } = await pool.query(
    `${VIEW} ${w} ORDER BY c.last_message_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { items: rows.map(toDto), total: total.rows[0].n as number };
}

export async function stats(agentId: string) {
  const { rows } = await pool.query(
    `SELECT
       count(*) FILTER (WHERE status = 'OPEN')::int AS open,
       count(*) FILTER (WHERE status = 'OPEN' AND assigned_agent_id IS NULL)::int AS unassigned,
       count(*) FILTER (WHERE status = 'OPEN' AND assigned_agent_id = $1)::int AS mine,
       count(*) FILTER (WHERE status = 'OPEN' AND last_sender_role = 'CUSTOMER')::int AS "awaitingReply"
     FROM conversations`,
    [agentId],
  );
  return rows[0];
}
