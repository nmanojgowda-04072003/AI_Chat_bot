import bcrypt from 'bcrypt';
import { pool, tx } from './pool';

const PASSWORD = 'Demo@12345'; // demo-only

async function user(c: any, name: string, email: string, role: string) {
  const hash = await bcrypt.hash(PASSWORD, 12);
  const { rows } = await c.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [name, email, hash, role],
  );
  return rows[0].id as string;
}

async function convo(c: any, customerId: string, agentId: string | null, status: string, msgs: [string, string | null, string][]) {
  const { rows } = await c.query(
    `INSERT INTO conversations (customer_id, assigned_agent_id, status, closed_at)
     VALUES ($1,$2,$3, CASE WHEN $3='CLOSED' THEN now() END) RETURNING id`,
    [customerId, agentId, status],
  );
  const id = rows[0].id;
  let last: [string, string] = ['', 'CUSTOMER'];
  for (const [type, sender, content] of msgs) {
    await c.query(`INSERT INTO messages (conversation_id, sender_id, type, content) VALUES ($1,$2,$3,$4)`, [id, sender, type, content]);
    if (type === 'TEXT') last = [content, sender === customerId ? 'CUSTOMER' : 'AGENT'];
  }
  await c.query(
    `UPDATE conversations SET last_message_preview = left($2,120), last_sender_role = $3, last_message_at = now() WHERE id = $1`,
    [id, last[0], last[1]],
  );
}

async function main() {
  await tx(async (c) => {
    const a1 = await user(c, 'Asha Rao', 'agent1@demo.com', 'AGENT');
    await user(c, 'Ben Carter', 'agent2@demo.com', 'AGENT');
    const c1 = await user(c, 'Chloe Kim', 'customer1@demo.com', 'CUSTOMER');
    const c2 = await user(c, 'Dev Patel', 'customer2@demo.com', 'CUSTOMER');
    const c3 = await user(c, 'Elena Rossi', 'customer3@demo.com', 'CUSTOMER');
    const { rows } = await c.query('SELECT count(*)::int AS n FROM conversations');
    if (rows[0].n > 0) return; // seed conversations only once
    await convo(c, c1, null, 'OPEN', [['TEXT', c1, "I haven't received my order confirmation email."]]);
    await convo(c, c2, a1, 'OPEN', [
      ['TEXT', c2, 'Hi, how long does express shipping take?'],
      ['SYSTEM', null, 'Asha Rao joined the conversation'],
      ['TEXT', a1, 'Express shipping takes 1 to 2 business days.'],
      ['TEXT', c2, 'Great, thanks! Can I still change my address?'],
    ]);
    await convo(c, c3, a1, 'CLOSED', [
      ['TEXT', c3, 'How do I return a jacket?'],
      ['SYSTEM', null, 'Asha Rao joined the conversation'],
      ['TEXT', a1, 'You can return it within 30 days of delivery for a full refund.'],
      ['SYSTEM', null, 'Conversation closed'],
    ]);
  });
  console.log('Seeded. Demo password: Demo@12345 (agent1@demo.com, customer1@demo.com, ...)');
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
