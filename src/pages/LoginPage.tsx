import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { demoUsers, useStore } from '@/store';

export default function LoginPage() {
  const user = useStore((s) => s.user);
  const login = useStore((s) => s.login);
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (user) return <Navigate to="/" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (login(email, password)) nav('/');
    else setError('Wrong email or password');
  };

  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 p-4 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
            <Flame size={22} />
          </div>
          <div>
            <div className="font-semibold">Bharat Gas Agency CRM</div>
            <div className="text-xs text-slate-500">Sign in to continue</div>
          </div>
        </div>
        <form onSubmit={submit} className="card space-y-3 p-5">
          <label className="block">
            <span className="label">Email</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </label>
          <label className="block">
            <span className="label">Password</span>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="btn-primary w-full" type="submit">
            Sign in
          </button>
        </form>
        <div className="mt-4 text-xs text-slate-500">
          <p className="mb-2">Demo logins (data stays in this browser):</p>
          <div className="grid gap-1.5">
            {demoUsers.map((u) => (
              <button
                key={u.email}
                type="button"
                className="flex justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:border-brand-300 dark:border-slate-800 dark:bg-slate-900"
                onClick={() => {
                  setEmail(u.email);
                  setPassword(u.hint);
                  setError('');
                }}
              >
                <span className="capitalize">{u.role}</span>
                <span className="text-slate-400">{u.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
