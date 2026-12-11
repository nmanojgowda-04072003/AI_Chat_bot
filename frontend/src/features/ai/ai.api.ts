import { api } from '../../services/apiClient';

export const suggestReply = (conversationId: string) =>
  api<{ suggestion: string; basedOnSeq: number | string }>('/api/ai/suggest-reply', { method: 'POST', body: { conversationId } });

export function aiErrorText(code: string): string {
  switch (code) {
    case 'AI_TIMEOUT': return 'The AI took too long. Try again.';
    case 'RATE_LIMITED': return 'Please wait a moment before asking again.';
    default: return 'AI suggestions are temporarily unavailable. You can continue responding manually.';
  }
}
