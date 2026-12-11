# AI Support Desk

A customer chats live with a support agent; the agent can ask AI for a reply draft, which a human must review and send.
React + TypeScript + Tailwind - Node + Express + Socket.IO - PostgreSQL - one AI provider (Anthropic, or a mock).

```
React app --HTTP--------> Express routes --+
           --WebSocket---> Socket.IO -------+--> services --> repositories --> PostgreSQL
                                            +--> AI provider (only when an agent asks)
```

Rules: PostgreSQL is the source of truth - save first, broadcast second - REST and sockets share one service layer.

## Run locally

```bash
docker compose up -d                      # PostgreSQL on :5433 (+ a test database)
cd backend  && npm install && npm run migrate && npm run seed && npm run dev   # API + sockets on :4000
cd frontend && npm install && npm run dev                                       # app on :5175
```

Backend settings are in `backend/.env` (copy `.env.example`); `AI_PROVIDER=mock` needs no key.
Frontend: `frontend/.env` with `VITE_API_URL` (default `http://localhost:4000`).

**Demo accounts (demo only):** `agent1@demo.com`, `agent2@demo.com`, `customer1@demo.com` ... password `Demo@12345`.

## Tests

| Command | What it runs |
| --- | --- |
| `cd backend && npm test` | 14 integration tests against a real PostgreSQL (the 10 priority cases, with REST and real sockets) |
| `cd frontend && npm test` | component and unit tests |
| `cd e2e && npm install && npx playwright install chromium && npx playwright test` | full customer + agent workflow in two browsers, including a database check |

## Deploy

Frontend on Vercel (`VITE_API_URL`; `vercel.json` rewrites all routes), backend on Render (build `npm ci && npm run build`, start `npm start`, pre-deploy `npm run migrate`, health check `/health`), PostgreSQL on Neon (pooled URL, SSL). Set `FRONTEND_ORIGIN` on the backend to the final Vercel URL. Do not use a serverless host for the backend: it must keep WebSockets open.

## Privacy and known limits

- With `AI_PROVIDER=anthropic`, message text (last 10 messages, no names or emails) is sent to the AI provider. Logs never contain message text.
- One backend instance (rooms and rate-limit counters are in memory); free hosting sleeps when idle.
- No password reset, email verification, refresh tokens, token revocation, file attachments, message editing or deletion, and no data-retention job.
- The JWT lives in localStorage (8 hours); CSP and plain-text rendering mitigate XSS.

