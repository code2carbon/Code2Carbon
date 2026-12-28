'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import LoginForm from '@/components/LoginForm';
import { DEMO_MODE } from '@/lib/workspace';
import LeafLogo from '@/components/LeafLogo';
import '../home-ui.css';
import '../signup/signup-ui.css';

function LoginCard() {
  const params = useSearchParams();
  const next = params.get('next');
  const created = params.get('created');

  return (
    <div className="card login-card glass-card">
      <div className="login-header">
        <LeafLogo />
        <h3>Welcome back</h3>
        <p>Sign in to register your institute, accept an invitation or continue your work.</p>
      </div>

      {DEMO_MODE && !created && (
        <div className="login-form">
          <div className="auth-note" role="status">
            Demo mode: leave the fields empty and press Sign In. Nothing is saved, and a refresh starts over.
          </div>
        </div>
      )}
      {created && (
        <div className="login-form">
          <div className="auth-note" role="status">
            {created === 'confirm'
              ? 'Account created. Open the confirmation link we emailed you, then sign in.'
              : 'Account created. Sign in to continue.'}
          </div>
        </div>
      )}
      <LoginForm next={next} defaultEmail={params.get('email') ?? ''} />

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
