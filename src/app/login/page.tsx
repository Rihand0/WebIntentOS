'use client';

import { useState, type FormEvent } from 'react';
import { Activity, LockKeyhole } from 'lucide-react';

export default function LoginPage() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(form.get('email')).trim().toLowerCase(), password: form.get('password') }),
      });
      if (response.ok) { window.location.replace('/payments'); return; }
      setError(response.status === 429 ? 'Too many attempts. Wait a minute and try again.' : 'Unable to sign in. Check your credentials and try again.');
    } catch {
      setError('Unable to connect. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-slate-100 flex items-center justify-center p-5">
      <section className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-sm p-8">
        <div className="flex items-center gap-2 text-indigo-600 font-bold"><Activity size={22}/> WebIntentOS</div>
        <h1 className="mt-6 text-2xl font-semibold text-slate-900">Sign in to your workspace</h1>
        <p className="mt-2 text-sm text-slate-500">Use your assigned account. Contact your administrator for access.</p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-sm font-medium text-slate-700">Email
            <input name="email" type="email" required autoComplete="username" maxLength={254}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Password
            <input name="password" type="password" required autoComplete="current-password" maxLength={128}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3" />
          </label>
          {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button disabled={busy} type="submit" className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-white font-semibold disabled:opacity-60">
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="mt-5 flex items-center gap-2 text-xs text-slate-500"><LockKeyhole size={15}/> Protected by server-side role checks.</p>
      </section>
    </main>
  );
}
