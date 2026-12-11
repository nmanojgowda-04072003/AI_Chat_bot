import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import Login from '../pages/Login';
import NotFound from '../pages/NotFound';
import Register from '../pages/Register';
import { PublicOnly, RequireAuth, homeFor } from './RequireAuth';

// each user downloads only their own code
const CustomerDashboard = lazy(() => import('../pages/CustomerDashboard'));
const CustomerChat = lazy(() => import('../pages/CustomerChat'));
const AgentInbox = lazy(() => import('../pages/AgentInbox'));

function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Spinner /></div>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/dashboard" element={<RequireAuth role="CUSTOMER"><CustomerDashboard /></RequireAuth>} />
        <Route path="/chat/new" element={<RequireAuth role="CUSTOMER"><CustomerChat /></RequireAuth>} />
        <Route path="/chat/:id" element={<RequireAuth role="CUSTOMER"><CustomerChat /></RequireAuth>} />
        <Route path="/agent" element={<RequireAuth role="AGENT"><AgentInbox /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
