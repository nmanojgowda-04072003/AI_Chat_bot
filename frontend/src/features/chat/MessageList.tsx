import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Message } from '../../types/api';
import { clock } from '../../utils/formatTime';
import { Button, ListSkeleton } from '../../components/ui';

const MessageItem = memo(function MessageItem({ m, mine, onRetry }: { m: Message; mine: boolean; onRetry: (m: Message) => void }) {
  if (m.type === 'SYSTEM') {
    return <li className="my-2 text-center text-xs text-slate-500">{m.content}</li>;
  }
  const failed = m.status === 'failed';
  const sending = m.status === 'sending';
  return (
    <li className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${mine ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200'} ${sending || failed ? 'opacity-60' : ''}`}>
        {!mine && <p className="mb-0.5 text-xs font-medium text-slate-500">{m.sender?.name}</p>}
        {/* plain text only: React escapes it */}
        <p className="whitespace-pre-wrap break-words">{m.content}</p>
        <p className={`mt-1 text-[11px] ${mine ? 'text-indigo-100' : 'text-slate-400'}`}>
          {sending ? 'Sending…' : failed ? (
            <button className="underline" onClick={() => onRetry(m)}>Failed, tap to retry</button>
          ) : clock(m.createdAt)}
        </p>
      </div>
    </li>
  );
});

export function MessageList({ messages, meId, loading, hasMore, loadingOlder, onLoadOlder, onRetry }: {
  messages: Message[]; meId: string; loading: boolean; hasMore: boolean; loadingOlder: boolean;
  onLoadOlder: () => void; onRetry: (m: Message) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prevHeight = useRef(0);
  const prevCount = useRef(0);
  const [unseen, setUnseen] = useState(false);

  const scrollDown = () => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; setUnseen(false); };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (messages.length > prevCount.current) {
      if (prevHeight.current && el.scrollTop < 40 && !atBottom.current) {
        // older messages were prepended: keep position
        el.scrollTop = el.scrollHeight - prevHeight.current;
      } else if (atBottom.current || prevCount.current === 0) scrollDown();
      else setUnseen(true);
    }
    prevCount.current = messages.length;
    prevHeight.current = el.scrollHeight;
  }, [messages]);

  useEffect(() => { prevCount.current = 0; atBottom.current = true; }, []);

  const onScroll = () => {
    const el = box.current!;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    if (atBottom.current) setUnseen(false);
    if (el.scrollTop < 40 && hasMore && !loadingOlder) { prevHeight.current = el.scrollHeight; onLoadOlder(); }
  };

  if (loading) return <ListSkeleton rows={5} />;
  return (
    <div className="relative flex-1 overflow-hidden">
      <div ref={box} onScroll={onScroll} className="h-full overflow-y-auto p-3">
        {loadingOlder && <p className="text-center text-xs text-slate-400">Loading older messages…</p>}
        <ul className="space-y-2" aria-live="polite" aria-label="Messages">
          {messages.map((m) => <MessageItem key={m.clientMessageId && m.sender ? `${m.sender.id}:${m.clientMessageId}` : m.id} m={m} mine={m.sender?.id === meId} onRetry={onRetry} />)}
        </ul>
      </div>
      {unseen && (
        <Button className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow" onClick={scrollDown}>New messages</Button>
      )}
    </div>
  );
}
