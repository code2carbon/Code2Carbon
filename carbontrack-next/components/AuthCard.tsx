'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { validateEmail } from '@/lib/workspace';
import LeafLogo from '@/components/LeafLogo';
import '@/app/home-ui.css';
import '@/app/signup/signup-ui.css';
import './auth-form.css';

/** Centred card used by the password-reset and email-confirmation pages. */
export default function AuthCard({ title, intro, children }: { title: string; intro: string; children?: ReactNode }) {
  return (
    <div className="home-page signup-page">
      <section className="login-section signup-section">
        <div className="container">
          <div className="login-wrapper">
            <div className="card login-card glass-card">
              <div className="login-header">
                <LeafLogo />
                <h3>{title}</h3>
                <p>{intro}</p>
              </div>
              {children}
              <div className="login-footer-text">
                <Link href="/login">Back to sign in</Link>
              </div>
              <div className="signup-back">
                <Link href="/">← Back to home</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/**
 * Asks for an email address and sends a link to it. Once sent, shows `sentMessage` and a
 * "Send again" button. `notice` explains why the form is shown (e.g. an expired link).
 */
export function EmailLinkForm({
  send,
  submitLabel,
  sentMessage,
  notice,
  sentTo = null,
}: {
  send: (email: string) => Promise<void>;
  submitLabel: string;
  sentMessage: string;
  notice?: string;
  /** Set when the first email has already been sent (sign-up). */
  sentTo?: string | null;
}) {
  const [email, setEmail] = useState(sentTo ?? '');
  const [sent, setSent] = useState(sentTo !== null);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const invalid = validateEmail(email);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      await send(email);
      setResent(sent);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="login-form" noValidate onSubmit={onSubmit}>
      {notice && !sent && <div className="auth-error" role="alert">{notice}</div>}
      {sent && (
        <div className="auth-note" role="status">
          {resent && <strong>Sent again. </strong>}
          {sentMessage} If it doesn&apos;t arrive at <strong>{email.trim()}</strong> in a few minutes, check your spam folder.
        </div>
      )}
      {error && <div className="auth-error" role="alert">{error}</div>}
      {!sent && (
        <div className="form-control">
          <label htmlFor="link-email">Email Address</label>
          <input
            type="email"
            id="link-email"
            autoComplete="email"
            placeholder="name@domain.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      )}
      <button type="submit" className={`btn ${sent ? 'btn-secondary' : 'btn-primary'} btn-block`} disabled={busy}>
        {busy ? 'Sending…' : sent ? 'Send again' : submitLabel}
      </button>
    </form>
  );
}
