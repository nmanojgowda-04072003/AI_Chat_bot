import { ButtonHTMLAttributes, ReactNode, createContext, useCallback, useContext, useState } from 'react';

export function Button({ loading, variant = 'primary', className = '', children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700',
    secondary: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-100',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  }[variant];
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={`rounded-md px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    >
      {loading ? 'Please wait…' : children}
    </button>
  );
}

export const Spinner = () => (
  <div role="status" aria-label="Loading" className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
);

export const Skeleton = ({ className = 'h-4 w-full' }: { className?: string }) => <div className={`skeleton ${className}`} />;

export const ListSkeleton = ({ rows = 4 }: { rows?: number }) => (
  <div className="space-y-3 p-3" aria-busy="true">
    {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-14 w-full" />)}
  </div>
);

export const EmptyState = ({ children }: { children: ReactNode }) => (
  <p className="p-6 text-center text-sm text-slate-500">{children}</p>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="m-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
    <p>{message}</p>
    {onRetry && <Button variant="secondary" className="mt-2" onClick={onRetry}>Retry</Button>}
  </div>
);

export const StatusBadge = ({ status }: { status: 'OPEN' | 'CLOSED' }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${status === 'OPEN' ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-700'}`}>
    {status === 'OPEN' ? 'Open' : 'Closed'}
  </span>
);

export const AwaitingBadge = () => (
  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Awaiting reply</span>
);

export const Field = ({ label, error, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) => (
  <label className="block text-sm">
    <span className="mb-1 block font-medium">{label}</span>
    <input {...rest} aria-invalid={!!error} className="w-full rounded-md border border-slate-300 px-3 py-2" />
    {error && <span className="mt-1 block text-red-700">{error}</span>}
  </label>
);

// ---- toasts ----
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, msg }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div role="status" aria-live="polite" className="fixed bottom-4 right-4 z-50 space-y-2">
        {items.map((t) => <div key={t.id} className="rounded-md bg-slate-900 px-4 py-2 text-sm text-white shadow">{t.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
