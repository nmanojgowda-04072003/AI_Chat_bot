import { ReactNode } from 'react';
import type { Conversation, User } from '../../types/api';
import { ErrorState } from '../../components/ui';
import { ConnectionBanner } from './ConnectionBanner';
import { MessageInput } from './MessageInput';
import { MessageList } from './MessageList';
import { useMessages } from './useMessages';
import { useSendMessage } from './useSendMessage';
import { useTyping } from './useTyping';

export function canWrite(user: User, c: Conversation) {
  if (c.status !== 'OPEN') return false;
  return user.role === 'CUSTOMER' ? c.customer.id === user.id : c.assignedAgent?.id === user.id;
}

/** Shared chat body for the customer chat page and the agent pane. */
export function ChatView({ conversation, user, draft, onDraftChange, aboveInput }: {
  conversation: Conversation; user: User; draft: string; onDraftChange: (v: string) => void;
  aboveInput?: ReactNode;
}) {
  const { messages, hasMore, isLoading, error, refetch, loadOlder, loadingOlder, patch } = useMessages(conversation.id);
  const { send, retry } = useSendMessage(conversation.id, patch);
  const writable = canWrite(user, conversation);
  const { typingName, notifyTyping, stopTyping } = useTyping(conversation.id, writable);

  let notice: string | null = null;
  if (conversation.status === 'CLOSED') {
    notice = user.role === 'CUSTOMER'
      ? 'This conversation is closed. Start a new conversation if you still need help.'
      : 'This conversation is closed. Reopen it to continue messaging.';
  } else if (user.role === 'AGENT' && conversation.assignedAgent?.id !== user.id) {
    notice = conversation.assignedAgent ? `Assigned to ${conversation.assignedAgent.name}. You can read but not reply.` : 'Take this conversation to reply.';
  } else if (user.role === 'CUSTOMER' && !conversation.assignedAgent) {
    notice = 'Waiting for an agent to join. You can keep adding details.';
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ConnectionBanner />
      {error ? <ErrorState message={error.message} onRetry={() => refetch()} /> : (
        <MessageList
          messages={messages} meId={user.id} loading={isLoading} hasMore={hasMore}
          loadingOlder={loadingOlder} onLoadOlder={loadOlder} onRetry={retry}
        />
      )}
      <div className="h-5 px-3 text-xs italic text-slate-500" aria-live="polite">{typingName ? `${typingName} is typing…` : ''}</div>
      {notice && <p className="border-t border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700">{notice}</p>}
      {aboveInput}
      <MessageInput
        value={draft} onChange={onDraftChange} disabled={!writable}
        onTyping={notifyTyping}
        onSend={(t) => { stopTyping(); send(t); }}
        placeholder={writable ? 'Type a message…' : 'Messaging is unavailable'}
      />
    </div>
  );
}
