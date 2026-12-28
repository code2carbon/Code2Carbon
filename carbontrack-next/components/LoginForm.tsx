'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DEMO_MODE, homePathNow, safeNext, signIn, validateEmail, validatePassword } from '@/lib/workspace';
import './auth-form.css';

/**
 * Email/password sign-in, shared by the homepage login section and /login.
 * Validates like the Flutter AuthService. After sign-in: `next` if given, else the workspace
 * (or onboarding when the user has no institution yet).
 */
export default function LoginForm({ next, defaultEmail = '' }: { next?: string | null; defaultEmail?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!DEMO_MODE) {
      const invalid = validateEmail(email) ?? validatePassword(password);
      if (invalid) return setError(invalid);
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      router.push(safeNext(next ?? null) ?? homePathNow());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
      setBusy(false);
    }
  };

  return (
    <form className="login-form" noValidate onSubmit={onSubmit}>
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      <div className="form-control">
        <label htmlFor="login-email">Email Address</label>
        <input type="email" id="login-email" autoComplete="email" placeholder="name@domain.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="form-control">
        <label htmlFor="login-password">Password</label>
        <input type="password" id="login-password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="login-actions-row">
        <label className="checkbox-label">
          <input type="checkbox" id="remember-me" defaultChecked />
          <span>Remember me</span>
        </label>
        <Link href="/forgot-password" className="forgot-pass">
          Forgot password?
        </Link>
      </div>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign In'}
      </button>
    </form>
  );
}
