import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Layout } from '../components/Layout';
import { ErrorState, Spinner, StatusBadge, useToast } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { ChatView } from '../features/chat/ChatView';
import { ConnectionBanner } from '../features/chat/ConnectionBanner';
import { MessageInput } from '../features/chat/MessageInput';
import { messagesKey } from '../features/chat/useMessages';
import { createConversation } from '../features/conversations/conversations.api';
import { useConversation } from '../features/conversations/useConversations';
import { ApiError } from '../services/apiClient';

function NewChat() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async (text: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { conversation, message } = await createConversation(text, crypto.randomUUID());
      qc.setQueryData(['conversation', conversation.id], conversation);
      qc.setQueryData(messagesKey(conversation.id), { items: [message], hasMore: false });
      qc.invalidateQueries({ queryKey: ['conversations'] });
      nav(`/chat/${conversation.id}`, { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OPEN_CONVERSATION_EXISTS') {
        const id = (e.details as { conversationId?: string } | undefined)?.conversationId;
        toast('You already have an open conversation.');
        nav(id ? `/chat/${id}` : '/dashboard', { replace: true });
      } else { toast((e as Error).message); setDraft(text); }
    } finally { setBusy(false); }
  };

  return (
    <div className="flex h-full flex-col">
      <ConnectionBanner />
      <div className="flex-1 p-6 text-center text-sm text-slate-500">Describe what you need help with. An agent will join shortly.</div>
      <MessageInput value={draft} onChange={setDraft} onSend={start} disabled={busy} placeholder="Type your first message…" />
    </div>
  );
}

export default function CustomerChat() {
  const { id } = useParams();
  const { user } = useAuth();
  const isNew = id === undefined || id === 'new';
  const q = useConversation(isNew ? undefined : id);
  const [draft, setDraft] = useState('');
  const c = q.data;

  return (
    <Layout fullHeight>
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col border-x border-slate-200 bg-slate-50">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2 text-sm">
          <Link to="/dashboard" className="text-indigo-700 underline">← Back</Link>
          <span className="font-medium">
            {isNew ? 'New conversation' : c ? (c.assignedAgent ? `Chatting with ${c.assignedAgent.name}` : 'Waiting for an agent') : ''}
          </span>
          {c ? <StatusBadge status={c.status} /> : <span />}
        </div>
        {isNew ? <NewChat /> : q.isLoading ? <div className="p-6"><Spinner /></div>
          : q.error || !c || !user ? (
            <ErrorState message={q.error ? (q.error as Error).message : 'Conversation not found.'} onRetry={() => q.refetch()} />
          ) : <ChatView conversation={c} user={user} draft={draft} onDraftChange={setDraft} />}
      </div>
    </Layout>
  );
}
