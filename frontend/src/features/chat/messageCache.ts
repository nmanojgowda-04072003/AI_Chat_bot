import type { Message, MessagePage } from '../../types/api';

export const seqOf = (m: Message) => Number(m.seq);

/** Insert or replace a message. Matches by id first, then by clientMessageId (swaps the temporary item). */
export function upsert(items: Message[], msg: Message): Message[] {
  const i = items.findIndex((m) => m.id === msg.id || (!!msg.clientMessageId && m.clientMessageId === msg.clientMessageId && m.sender?.id === msg.sender?.id));
  if (i >= 0) {
    const next = items.slice();
    next[i] = msg;
    return next;
  }
  return [...items, msg];
}

export function mergeMany(items: Message[], incoming: Message[]): Message[] {
  return incoming.reduce(upsert, items);
}

export const highestSeq = (items: Message[]): number =>
  items.reduce((max, m) => (m.status ? max : Math.max(max, seqOf(m))), 0);

export const emptyPage: MessagePage = { items: [], hasMore: false };
