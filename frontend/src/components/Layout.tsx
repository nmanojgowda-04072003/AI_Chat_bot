import { ReactNode } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { Button } from './ui';

export function Layout({ children, fullHeight }: { children: ReactNode; fullHeight?: boolean }) {
  const { user, logout } = useAuth();
  return (
    <div className={`flex flex-col ${fullHeight ? 'h-screen' : 'min-h-screen'}`}>
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2">
        <h1 className="text-base font-semibold">AI Support Desk</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden sm:inline text-slate-600">{user?.name} ({user?.role === 'AGENT' ? 'Agent' : 'Customer'})</span>
          <Button variant="secondary" onClick={() => logout()}>Log out</Button>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  );
}
