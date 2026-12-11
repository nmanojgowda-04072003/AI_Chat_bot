export type Role = 'CUSTOMER' | 'AGENT';
export interface User { id: string; name: string; email: string; role: Role }
export interface AuthResult { user: User; token: string }

export interface Conversation {
  id: string;
  status: 'OPEN' | 'CLOSED';
  customer: { id: string; name: string };
  assignedAgent: { id: string; name: string } | null;
  lastMessagePreview: string;
  lastMessageAt: string;
  lastSenderRole: Role | null;
  createdAt: string;
  closedAt: string | null;
}
export interface Paged<T> { items: T[]; page: number; pageSize: number; total: number }
export interface Stats { open: number; unassigned: number; mine: number; awaitingReply: number }

export interface Message {
  id: string;
  seq: number | string;
  conversationId: string;
  type: 'TEXT' | 'SYSTEM';
  content: string;
  sender: { id: string; name: string; role: Role } | null;
  clientMessageId: string | null;
  createdAt: string;
  /** client-only */
  status?: 'sending' | 'failed';
}
export interface MessagePage { items: Message[]; hasMore: boolean }

export type SendAck = { ok: true; message: Message } | { ok: false; code: string; message: string };
