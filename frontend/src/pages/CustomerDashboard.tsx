import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { Button } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { ConversationList } from '../features/conversations/ConversationList';
import { useConversations } from '../features/conversations/useConversations';

export default function CustomerDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const q = useConversations({ pageSize: 50 });
  const open = q.data?.items.find((c) => c.status === 'OPEN');

  return (
    <Layout>
      <div className="mx-auto w-full max-w-2xl p-4">
        <h2 className="text-xl font-semibold">Welcome, {user?.name}</h2>
        <div className="my-4">
          {open
            ? <Link to={`/chat/${open.id}`}><Button>Continue conversation</Button></Link>
            : <Button disabled={q.isLoading} onClick={() => nav('/chat/new')}>Start Conversation</Button>}
        </div>
        <h3 className="mb-2 text-sm font-medium text-slate-600">Your conversations</h3>
        <div className="overflow-hidden rounded-md border border-slate-200">
          <ConversationList
            items={q.data?.items} loading={q.isLoading} error={q.error} onRetry={() => q.refetch()}
            emptyText="You don't have any conversations yet. Start a new conversation to get support."
            showCustomer={false} onSelect={(id) => nav(`/chat/${id}`)}
          />
        </div>
      </div>
    </Layout>
  );
}
