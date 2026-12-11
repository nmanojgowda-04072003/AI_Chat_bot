-- Up Migration
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(100) NOT NULL,
  email         CITEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('CUSTOMER', 'AGENT')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE conversations (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id          UUID NOT NULL REFERENCES users(id),
  assigned_agent_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  status               TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  last_message_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_preview VARCHAR(120) NOT NULL DEFAULT '',
  last_sender_role     TEXT CHECK (last_sender_role IN ('CUSTOMER', 'AGENT')),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at            TIMESTAMPTZ
);

CREATE TABLE messages (
  seq               BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id   UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id         UUID REFERENCES users(id),
  type              TEXT NOT NULL DEFAULT 'TEXT' CHECK (type IN ('TEXT', 'SYSTEM')),
  content           TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
  client_message_id UUID,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((type = 'SYSTEM' AND sender_id IS NULL) OR (type = 'TEXT' AND sender_id IS NOT NULL))
);

CREATE UNIQUE INDEX one_open_conversation_per_customer
  ON conversations (customer_id) WHERE status = 'OPEN';
CREATE INDEX idx_conversations_customer ON conversations (customer_id, last_message_at DESC);
CREATE INDEX idx_conversations_status   ON conversations (status, last_message_at DESC);
CREATE INDEX idx_conversations_agent    ON conversations (assigned_agent_id, status);
CREATE INDEX idx_messages_conversation_seq ON messages (conversation_id, seq);
CREATE UNIQUE INDEX uniq_client_message
  ON messages (sender_id, client_message_id) WHERE client_message_id IS NOT NULL;

-- Down Migration
DROP TABLE messages;
DROP TABLE conversations;
DROP TABLE users;
