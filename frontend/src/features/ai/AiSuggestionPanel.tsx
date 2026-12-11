import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../services/apiClient';
import { Button } from '../../components/ui';
import { messagesKey } from '../chat/useMessages';
import { highestSeq } from '../chat/messageCache';
import type { MessagePage } from '../../types/api';
import { aiErrorText, suggestReply } from './ai.api';

type State =
  | { s: 'idle' }
  | { s: 'loading' }
  | { s: 'ready'; text: string; basedOnSeq: number }
  | { s: 'error'; text: string; retry: boolean };

/** AI draft panel. Never sends anything: "Use" only copies the draft into the message box. */
export function AiSuggestionPanel({ conversationId, enabled, onUse }: {
  conversationId: string; enabled: boolean; onUse: (text: string) => void;
}) {
  const [state, setState] = useState<State>({ s: 'idle' });
  // read-only subscription to the message cache, to detect newer customer messages
  const qc = useQueryClient();
  const cache = useQuery<MessagePage>({
    queryKey: messagesKey(conversationId),
    enabled: false,
    queryFn: async () => qc.getQueryData<MessagePage>(messagesKey(conversationId)) ?? { items: [], hasMore: false },
  });
  const latest = highestSeq((cache.data?.items ?? []).filter((m) => m.sender?.role === 'CUSTOMER'));

  const generate = async () => {
    setState({ s: 'loading' });
    try {
      const r = await suggestReply(conversationId);
      setState({ s: 'ready', text: r.suggestion, basedOnSeq: Number(r.basedOnSeq) });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'AI_UNAVAILABLE';
      setState({ s: 'error', text: aiErrorText(code), retry: code === 'AI_TIMEOUT' || code === 'RATE_LIMITED' });
    }
  };

  if (state.s === 'idle') {
    return (
      <div className="border-t border-slate-200 bg-white px-3 pt-2">
        <Button variant="secondary" disabled={!enabled} onClick={generate}>Generate AI reply</Button>
      </div>
    );
  }
  const outdated = state.s === 'ready' && latest > state.basedOnSeq;
  return (
    <section aria-label="AI suggestion" className="border-t border-indigo-200 bg-indigo-50 p-3 text-sm">
      {state.s === 'loading' && <p role="status">Drafting a reply…</p>}
      {state.s === 'error' && (
        <div role="alert" className="space-y-2">
          <p className="text-red-800">{state.text}</p>
          <div className="flex gap-2">
            {state.retry && <Button variant="secondary" onClick={generate}>Retry</Button>}
            <Button variant="secondary" onClick={() => setState({ s: 'idle' })}>Dismiss</Button>
          </div>
        </div>
      )}
      {state.s === 'ready' && (
        <div className="space-y-2">
          {outdated && <span className="rounded bg-amber-200 px-2 py-0.5 text-xs font-medium text-amber-900">Outdated: a newer customer message arrived. Regenerate.</span>}
          <p className="whitespace-pre-wrap">{state.text}</p>
          <div className="flex gap-2">
            <Button onClick={() => { onUse(state.text); setState({ s: 'idle' }); }}>Use</Button>
            <Button variant="secondary" onClick={generate}>Regenerate</Button>
            <Button variant="secondary" onClick={() => setState({ s: 'idle' })}>Dismiss</Button>
          </div>
        </div>
      )}
    </section>
  );
}
