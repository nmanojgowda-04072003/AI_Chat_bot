import { memo } from 'react';
import type { Conversation } from '../../types/api';
import { relative } from '../../utils/formatTime';
import { AwaitingBadge, EmptyState, ErrorState, ListSkeleton, StatusBadge } from '../../components/ui';

const Row = memo(function Row({ c, selected, showCustomer, onSelect }: {
  c: Conversation; selected: boolean; showCustomer: boolean; onSelect: (id: string) => void;
}) {
  const awaiting = c.status === 'OPEN' && c.lastSenderRole === 'CUSTOMER';
  return (
    <li>
      <button
        onClick={() => onSelect(c.id)} aria-current={selected}
        className={`w-full border-b border-slate-200 p-3 text-left hover:bg-slate-100 ${selected ? 'bg-indigo-50' : 'bg-white'}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-medium">{showCustomer ? c.customer.name : c.assignedAgent ? `Agent: ${c.assignedAgent.name}` : 'Waiting for an agent'}</span>
          <span className="shrink-0 text-xs text-slate-500">{relative(c.lastMessageAt)}</span>
        </div>
        <p className="mt-0.5 truncate text-sm text-slate-600">{c.lastMessagePreview}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <StatusBadge status={c.status} />
          {awaiting && showCustomer && <AwaitingBadge />}
          {showCustomer && <span className="text-xs text-slate-500">{c.assignedAgent ? c.assignedAgent.name : 'Unassigned'}</span>}
        </div>
      </button>
    </li>
  );
});

export function ConversationList({ items, loading, error, onRetry, emptyText, selectedId, showCustomer, onSelect }: {
  items: Conversation[] | undefined; loading: boolean; error?: Error | null; onRetry: () => void;
  emptyText: string; selectedId?: string; showCustomer: boolean; onSelect: (id: string) => void;
}) {
  if (loading) return <ListSkeleton />;
  if (error) return <ErrorState message={error.message} onRetry={onRetry} />;
  if (!items?.length) return <EmptyState>{emptyText}</EmptyState>;
  return <ul>{items.map((c) => <Row key={c.id} c={c} selected={c.id === selectedId} showCustomer={showCustomer} onSelect={onSelect} />)}</ul>;
}
