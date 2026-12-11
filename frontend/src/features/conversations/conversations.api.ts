import { api } from '../../services/apiClient';
import type { Conversation, Message, Paged, Stats } from '../../types/api';

export interface ListFilters { status?: 'OPEN' | 'CLOSED'; filter?: 'all' | 'unassigned' | 'mine'; page?: number; pageSize?: number }

export const listConversations = (f: ListFilters) => {
  const q = new URLSearchParams();
  Object.entries(f).forEach(([k, v]) => v !== undefined && q.set(k, String(v)));
  return api<Paged<Conversation>>(`/api/conversations?${q}`);
};
export const getConversation = (id: string) => api<{ conversation: Conversation }>(`/api/conversations/${id}`).then((r) => r.conversation);
export const getStats = () => api<Stats>('/api/conversations/stats');
export const createConversation = (content: string, clientMessageId: string) =>
  api<{ conversation: Conversation; message: Message }>('/api/conversations', { method: 'POST', body: { content, clientMessageId } });
const patch = (id: string, action: string, body?: unknown) =>
  api<{ conversation: Conversation }>(`/api/conversations/${id}/${action}`, { method: 'PATCH', body }).then((r) => r.conversation);
export const assign = (id: string) => patch(id, 'assign');
export const unassign = (id: string) => patch(id, 'unassign');
export const setStatus = (id: string, status: 'OPEN' | 'CLOSED') => patch(id, 'status', { status });
