import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Layout } from '../components/Layout';
import { Button, ErrorState, Spinner, StatusBadge, useToast } from '../components/ui';
import { AiSuggestionPanel } from '../features/ai/AiSuggestionPanel';
import { useAuth } from '../features/auth/AuthContext';
import { ChatView, canWrite } from '../features/chat/ChatView';
import { assign, setStatus, unassign } from '../features/conversations/conversations.api';
import { ConversationList } from '../features/conversations/ConversationList';
import { useConversation, useConversations, useStats } from '../features/conversations/useConversations';
import { ApiError } from '../services/apiClient';
import type { Conversation } from '../types/api';

const TABS = [
  { key: 'unassigned', label: 'Unassigned', filters: { status: 'OPEN', filter: 'unassigned' } },
  { key: 'mine', label: 'Mine', filters: { status: 'OPEN', filter: 'mine' } },
  { key: 'open', label: 'All open', filters: { status: 'OPEN', filter: 'all' } },
  { key: 'closed', label: 'Closed', filters: { status: 'CLOSED', filter: 'all' } },
] as const;

function Tiles() {
  const { data } = useStats();
  const items = [['Open', data?.open], ['Unassigned', data?.unassigned], ['Mine', data?.mine], ['Awaiting reply', data?.awaitingReply]] as const;
  return (
    <div className="grid grid-cols-4 gap-2 border-b border-slate-200 bg-white p-2">
      {items.map(([label, n]) => (
        <div key={label} className="rounded-md bg-slate-100 px-2 py-1 text-center">
          <div className="text-lg font-semibold">{n ?? '–'}</div>
          <div className="text-[11px] text-slate-600">{label}</div>
        </div>
      ))}
    </div>
  );
}

function AgentPane({ id, onBack }: { id: string; onBack: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useConversation(id);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const c = q.data;

  const run = async (name: string, fn: (id: string) => Promise<Conversation>) => {
    setBusy(name);
    try {
      const updated = await fn(id);
      qc.setQueryData(['conversation', id], updated);
    } catch (e) {
      toast(e instanceof ApiError && e.code === 'ALREADY_ASSIGNED' ? 'Another agent already took this conversation.' : (e as Error).message);
      qc.invalidateQueries({ queryKey: ['conversation', id] });
    } finally {
      qc.invalidateQueries({ queryKey: ['conversations'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
      setBusy(null);
    }
  };

  if (q.isLoading) return <div className="p-6"><Spinner /></div>;
  if (q.error || !c || !user) return <ErrorState message={q.error ? (q.error as Error).message : 'Conversation not found.'} onRetry={() => q.refetch()} />;

  const mine = c.assignedAgent?.id === user.id;
  const open = c.status === 'OPEN';
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <Button variant="secondary" className="md:hidden" onClick={onBack}>← Inbox</Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{c.customer.name}</p>
          <p className="text-xs text-slate-500">{c.assignedAgent ? `Assigned to ${c.assignedAgent.name}` : 'Unassigned'}</p>
        </div>
        <StatusBadge status={c.status} />
        <Button loading={busy === 'take'} disabled={!open || !!c.assignedAgent || !!busy} onClick={() => run('take', assign)}>Take</Button>
        <Button variant="secondary" loading={busy === 'release'} disabled={!open || !mine || !!busy} onClick={() => run('release', unassign)}>Release</Button>
        <Button variant="danger" loading={busy === 'close'} disabled={!open || !mine || !!busy} onClick={() => run('close', (i) => setStatus(i, 'CLOSED'))}>Close</Button>
        <Button variant="secondary" loading={busy === 'reopen'} disabled={open || !mine || !!busy} onClick={() => run('reopen', (i) => setStatus(i, 'OPEN'))}>Reopen</Button>
      </div>
      <div className="min-h-0 flex-1">
        <ChatView
          key={c.id} conversation={c} user={user} draft={draft} onDraftChange={setDraft}
          aboveInput={mine && open ? <AiSuggestionPanel conversationId={c.id} enabled={canWrite(user, c)} onUse={setDraft} /> : null}
        />
      </div>
    </div>
  );
}

export default function AgentInbox() {
  const [params, setParams] = useSearchParams();
  const selected = params.get('c') ?? undefined;
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('unassigned');
  const [page, setPage] = useState(1);
  const def = TABS.find((t) => t.key === tab)!;
  const q = useConversations({ ...def.filters, page, pageSize: 20 });
  const totalPages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;

  return (
    <Layout fullHeight>
      <div className="flex min-h-0 flex-1">
        <aside className={`${selected ? 'hidden md:flex' : 'flex'} w-full min-h-0 flex-col border-r border-slate-200 bg-white md:w-96`}>
          <Tiles />
          <div role="tablist" className="flex border-b border-slate-200 text-sm">
            {TABS.map((t) => (
              <button
                key={t.key} role="tab" aria-selected={tab === t.key}
                onClick={() => { setTab(t.key); setPage(1); }}
                className={`flex-1 px-2 py-2 ${tab === t.key ? 'border-b-2 border-indigo-600 font-medium text-indigo-700' : 'text-slate-600'}`}
              >{t.label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ConversationList
              items={q.data?.items} loading={q.isLoading} error={q.error} onRetry={() => q.refetch()}
              emptyText="Nothing here. New customer conversations appear automatically."
              selectedId={selected} showCustomer onSelect={(id) => setParams({ c: id })}
            />
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 p-2 text-sm">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {page} of {totalPages}</span>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </aside>
        <section className={`${selected ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col bg-slate-50`}>
          {selected
            ? <AgentPane key={selected} id={selected} onBack={() => setParams({})} />
            : <p className="m-auto text-sm text-slate-500">Select a conversation to view it.</p>}
        </section>
      </div>
    </Layout>
  );
}
