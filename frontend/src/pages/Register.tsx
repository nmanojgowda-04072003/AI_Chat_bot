import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Field } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { ApiError } from '../services/apiClient';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim() || name.length > 100) errs.name = 'Enter your name (up to 100 characters).';
    if (!EMAIL_RE.test(email)) errs.email = 'Enter a valid email address.';
    if (password.length < 8) errs.password = 'Password must be at least 8 characters.';
    else if (password.length > 72) errs.password = 'Password must be at most 72 characters.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setFormError(null);
    try {
      await register(name.trim(), email.trim(), password);
      nav('/dashboard', { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError && err.code === 'EMAIL_TAKEN' ? 'An account with this email already exists.' : (err as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto mt-16 w-full max-w-sm px-4">
      <h1 className="mb-4 text-2xl font-semibold">Create your account</h1>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Field label="Password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
        <Button type="submit" loading={busy} className="w-full">Register</Button>
      </form>
      <p className="mt-4 text-sm">Already have an account? <Link className="text-indigo-700 underline" to="/login">Log in</Link></p>
    </div>
  );
}
