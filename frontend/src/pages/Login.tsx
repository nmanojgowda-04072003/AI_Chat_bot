import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Field } from '../components/ui';
import { EXPIRED_KEY, useAuth } from '../features/auth/AuthContext';
import { ApiError } from '../services/apiClient';
import { homeFor } from '../routes/RequireAuth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expired] = useState(() => { const v = sessionStorage.getItem(EXPIRED_KEY); sessionStorage.removeItem(EXPIRED_KEY); return !!v; });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!EMAIL_RE.test(email)) errs.email = 'Enter a valid email address.';
    if (password.length < 8) errs.password = 'Password must be at least 8 characters.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setFormError(null);
    try {
      const u = await login(email.trim(), password);
      nav(homeFor(u.role), { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError && err.code === 'INVALID_CREDENTIALS' ? 'Incorrect email or password.' : (err as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto mt-16 w-full max-w-sm px-4">
      <h1 className="mb-4 text-2xl font-semibold">Log in</h1>
      {expired && <p role="alert" className="mb-3 rounded bg-amber-100 p-2 text-sm">Your session expired. Please log in again.</p>}
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
        <Button type="submit" loading={busy} className="w-full">Log in</Button>
      </form>
      <p className="mt-4 text-sm">New customer? <Link className="text-indigo-700 underline" to="/register">Create an account</Link></p>
    </div>
  );
}
