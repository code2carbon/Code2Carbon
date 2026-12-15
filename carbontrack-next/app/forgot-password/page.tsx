'use client';

/*
 * Forgot password, following the Flutter flow (auth_form_content.dart + set_new_password_sheet.dart):
 *   1. enter the account email → a recovery code is "sent"
 *   2. enter the recovery code + a new password → password updated and signed in
 * Static for now: no email is sent. The code is shown on the page instead (lib/workspace.ts keeps
 * only its hash). Later this maps to Supabase resetPasswordForEmail + verifyOTP(recovery) + updateUser.
 */

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DEMO_MODE,
  homePathNow,
  requestPasswordReset,
  resetPassword,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
} from '@/lib/workspace';
import LeafLogo from '@/components/LeafLogo';
import '../home-ui.css';
import '../signup/signup-ui.css';
import '@/components/auth-form.css';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    const invalid = DEMO_MODE ? null : validateEmail(email);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      setDemoCode(await requestPasswordReset(email));
      setStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email.');
    } finally {
      setBusy(false);
    }
  };

  const updatePassword = async (e: FormEvent) => {
    e.preventDefault();
    const invalid = DEMO_MODE
      ? null
      : (code.trim().length < 6 ? 'Enter the recovery code from your email.' : null) ??
      validatePassword(password) ??
      validateConfirmPassword(confirm, password);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email, code, password);
      router.push(homePathNow());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password.');
      setBusy(false);
    }
  };

  return (
    <div className="home-page signup-page">
      <section className="login-section signup-section">
        <div className="container">
          <div className="login-wrapper">
            <div className="card login-card glass-card">
              <div className="login-header">
                <LeafLogo />
                <h3>{step === 'request' ? 'Reset your password' : 'Set a new password'}</h3>
                <p>
                  {step === 'request'
                    ? 'Enter the email you signed up with and we’ll send you a recovery code.'
                    : `Enter the recovery code sent to ${email.trim() || 'your email'} and choose a new password.`}
                </p>
              </div>

              {step === 'request' ? (
                <form className="login-form" noValidate onSubmit={sendCode}>
                  {error && <div className="auth-error" role="alert">{error}</div>}
                  <div className="form-control">
                    <label htmlFor="reset-email">Email Address</label>
                    <input
                      type="email"
                      id="reset-email"
                      autoComplete="email"
                      placeholder="name@domain.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                    {busy ? 'Sending…' : 'Send Recovery Code'}
                  </button>
                </form>
              ) : (
                <form className="login-form" noValidate onSubmit={updatePassword}>
                  <div className="auth-note" role="status">
                    If an account exists for <strong>{email.trim() || 'your email'}</strong>, a password reset email has been sent.
                    {demoCode && (
                      <>
                        {' '}
                        Demo mode (no email is sent yet): your recovery code is <strong>{demoCode}</strong>.
                      </>
                    )}
                  </div>
                  {error && <div className="auth-error" role="alert">{error}</div>}
                  <div className="form-control">
                    <label htmlFor="reset-code">Recovery Code (from email)</label>
                    <input
                      id="reset-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="6-digit code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </div>
                  <div className="form-control">
                    <label htmlFor="reset-password">New Password</label>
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
                    <label htmlFor="reset-confirm">Confirm Password</label>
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
                  <button
                    type="button"
                    className="btn btn-secondary btn-block"
                    disabled={busy}
                    onClick={() => {
                      setCode('');
                      void sendCode();
                    }}
                  >
                    Resend Code
                  </button>
                </form>
              )}

              <div className="login-footer-text">
                Remembered it? <Link href="/login">Back to sign in</Link>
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
