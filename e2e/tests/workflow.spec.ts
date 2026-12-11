import { expect, test } from '@playwright/test';
import { Client } from 'pg';

const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5433/support_desk';

test('customer and agent complete the full workflow', async ({ browser }) => {
  const stamp = Date.now();
  const name = `E2E ${stamp}`;
  const email = `e2e${stamp}@test.com`;
  const customerCtx = await browser.newContext();
  const agentCtx = await browser.newContext();
  const customer = await customerCtx.newPage();
  const agent = await agentCtx.newPage();

  // 1. customer registers and starts a conversation
  await customer.goto('/register');
  await customer.getByLabel('Name').fill(name);
  await customer.getByLabel('Email').fill(email);
  await customer.getByLabel('Password').fill('Demo@12345');
  await customer.getByRole('button', { name: 'Register' }).click();
  await customer.getByRole('button', { name: 'Start Conversation' }).click();
  await customer.getByRole('textbox', { name: 'Message' }).fill("I haven't received my order confirmation.");
  await customer.getByRole('button', { name: 'Send' }).click();
  await expect(customer).toHaveURL(/\/chat\/[0-9a-f-]{36}/);
  await expect(customer.getByText('Waiting for an agent to join').first()).toBeVisible();

  // 2. agent is already logged in; conversation appears in Unassigned without refresh
  await agent.goto('/login');
  await agent.getByLabel('Email').fill('agent1@demo.com');
  await agent.getByLabel('Password').fill('Demo@12345');
  await agent.getByRole('button', { name: 'Log in' }).click();
  await expect(agent.getByRole('button', { name: new RegExp(name) })).toBeVisible();

  // 3. take it; customer sees "joined"
  await agent.getByRole('button', { name: new RegExp(name) }).click();
  await agent.getByRole('button', { name: 'Take', exact: true }).click();
  await expect(customer.getByText(/joined the conversation/)).toBeVisible();

  // 4. AI draft (mock), edit, send; customer sees it
  await agent.getByRole('button', { name: 'Generate AI reply' }).click();
  await agent.getByRole('button', { name: 'Use', exact: true }).click();
  const box = agent.getByRole('textbox', { name: 'Message' });
  await expect(box).not.toHaveValue('');
  await box.fill((await box.inputValue()) + ' (edited by agent)');
  await agent.getByRole('button', { name: 'Send' }).click();
  await expect(customer.getByText('(edited by agent)')).toBeVisible();

  // customer replies; typing and live delivery
  await customer.getByRole('textbox', { name: 'Message' }).fill('Thanks, that helps.');
  await customer.getByRole('button', { name: 'Send' }).click();
  await expect(agent.getByText('Thanks, that helps.')).toBeVisible();

  // 5. refresh both: history persists
  await customer.reload();
  await agent.reload();
  await expect(customer.getByText('(edited by agent)')).toBeVisible();
  await expect(agent.getByText('Thanks, that helps.')).toBeVisible();

  // 6. both messages and the system message exist in PostgreSQL
  const db = new Client({ connectionString: DB });
  await db.connect();
  const { rows } = await db.query(
    `SELECT m.type, m.content FROM messages m JOIN conversations c ON c.id = m.conversation_id
     JOIN users u ON u.id = c.customer_id WHERE u.email = $1 ORDER BY m.seq`, [email]);
  await db.end();
  expect(rows.some((r) => r.type === 'SYSTEM' && /joined/.test(r.content))).toBe(true);
  expect(rows.some((r) => r.content.includes('(edited by agent)'))).toBe(true);
  expect(rows.some((r) => r.content === 'Thanks, that helps.')).toBe(true);

  // 7. close: both screens locked
  await agent.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(agent.getByText('This conversation is closed. Reopen it to continue messaging.')).toBeVisible();
  await expect(customer.getByText('This conversation is closed. Start a new conversation if you still need help.')).toBeVisible();
  await expect(customer.getByRole('textbox', { name: 'Message' })).toBeDisabled();

  // 8. reopen: customer can type again
  await agent.getByRole('button', { name: 'Reopen' }).click();
  await expect(customer.getByRole('textbox', { name: 'Message' })).toBeEnabled();
});

