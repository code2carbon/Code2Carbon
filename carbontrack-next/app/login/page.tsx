'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import LoginForm from '@/components/LoginForm';
import { homePath, safeNext, useDb } from '@/lib/workspace';
import LeafLogo from '@/components/LeafLogo';
import '../home-ui.css';
import '../signup/signup-ui.css';

function LoginCard() {
  const params = useSearchParams();
  const router = useRouter();
  const db = useDb();
  // Signed in: back to the page that asked for it, else the workspace (or setup, with no institution yet).
  const go = db?.session ? safeNext(params.get('next')) ?? homePath(db) : null;

  useEffect(() => {
    if (go) router.replace(go);
  }, [go, router]);

  return (
    <div className="card login-card glass-card">
      <div className="login-header">
        <LeafLogo />
        <h3>Welcome back</h3>
        <p>Sign in to register your institute, accept an invitation or continue your work.</p>
      </div>

      {params.get('reset') && (
        <div className="login-form">
          <div className="auth-note" role="status">
            <strong>Password updated.</strong> Sign in with your new password.
          </div>
        </div>
      )}
      <LoginForm />

      <div className="login-footer-text">
        Don&apos;t have an account?{' '}
        <Link href="/signup">Create account</Link>
      </div>
      <div className="signup-back">
        <Link href="/">← Back to home</Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="home-page signup-page">
      <section className="login-section signup-section">
        <div className="container">
          <div className="login-wrapper">
            <Suspense fallback={null}>
              <LoginCard />
            </Suspense>
          </div>
        </div>
      </section>
    </div>
  );
}
