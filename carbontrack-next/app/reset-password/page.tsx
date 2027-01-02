'use client';

/*
 * Opened from the link in the password-reset email. Supabase signs the user in from the link and
 * reports PASSWORD_RECOVERY (see lib/workspace.ts); only then is the new-password form shown.
 * Expired, used or missing links get a "Send a new link" form instead.
 */

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import AuthCard, { EmailLinkForm } from '@/components/AuthCard';
import {
  emailLinkError,
  requestPasswordReset,
  updatePassword,
  useDb,
  validateConfirmPassword,
  validatePassword,
} from '@/lib/workspace';

export default function ResetPasswordPage() {
  const router = useRouter();
  const db = useDb();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const invalid = validatePassword(password) ?? validateConfirmPassword(confirm, password);
    if (invalid) return setError(invalid);
    setBusy(true); // stays on after success, until the sign-in page opens
    setError(null);
    try {
      await updatePassword(password);
      router.replace('/login?reset=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password.');
      setBusy(false);
    }
  };

  if (!db) return <AuthCard title="Set a new password" intro="Checking your reset link…" />;

  if (!busy && (emailLinkError || !db.recovery))
    return (
      <AuthCard title="Reset your password" intro="Enter your email and we’ll send you a new reset link.">
        <EmailLinkForm
          send={requestPasswordReset}
          submitLabel="Send a new link"
          sentMessage="We’ve sent you an email. Click the link in it to choose a new password."
          notice={
            emailLinkError
              ? 'This password reset link has expired or was already used.'
              : error ?? 'To choose a new password, open this page from the link in your password reset email.'
          }
        />
      </AuthCard>
    );

  return (
    <AuthCard title="Set a new password" intro="Choose a new password for your account.">
      <form className="login-form" noValidate onSubmit={onSubmit}>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className="form-control">
          <label htmlFor="reset-password">New password</label>
          <input
            type="password"
            id="reset-password"
            autoComplete="new-password"
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="form-control">
          <label htmlFor="reset-confirm">Confirm password</label>
          <input
            type="password"
            id="reset-confirm"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Updating…' : 'Update Password'}
        </button>
      </form>
    </AuthCard>
  );
}
