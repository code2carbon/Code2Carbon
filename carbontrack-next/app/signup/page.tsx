'use client';

/*
 * Sign-up: create the account, then sign in. After sign-in the user registers their institute
 * or accepts an invitation that was emailed to them (/onboarding).
 */

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  signOut,
  signUp,
  DEMO_MODE,
  DEMO_EMAIL,
  validateConfirmPassword,
  validateEmail,
  validateFullName,
  validatePassword,
} from '@/lib/workspace';
import '../home-ui.css';
import './signup-ui.css';
import '@/components/auth-form.css';
import LeafLogo from '@/components/LeafLogo';

type Fields = { name: string; email: string; password: string; confirm: string };
type Errors = Partial<Record<keyof Fields, string>>;

/** Same rules and messages as the Flutter AuthService validators. */
const validate = (f: Fields): Errors => {
  if (DEMO_MODE) return {};
  const e: Errors = {
    name: validateFullName(f.name) ?? undefined,
    email: validateEmail(f.email) ?? undefined,
    password: validatePassword(f.password) ?? undefined,
    confirm: validateConfirmPassword(f.confirm, f.password) ?? undefined,
  };
  return Object.fromEntries(Object.entries(e).filter(([, m]) => m)) as Errors;
};

const Field = ({
  id,
  label,
  type,
  placeholder,
  autoComplete,
  value,
  error,
  readOnly,
  onChange,
}: {
  id: keyof Fields;
  label: string;
  type: string;
  placeholder: string;
  autoComplete: string;
  value: string;
  error?: string;
  readOnly?: boolean;
  onChange: (id: keyof Fields, v: string) => void;
}) => (
  <div className={`form-control${error ? ' has-error' : ''}`}>
    <label htmlFor={`signup-${id}`}>{label}</label>
    <input
      id={`signup-${id}`}
      name={id}
      type={type}
      placeholder={placeholder}
      autoComplete={autoComplete}
      value={value}
      readOnly={readOnly}
      aria-invalid={!!error}
      aria-describedby={error ? `signup-${id}-error` : undefined}
      onChange={(e) => onChange(id, e.target.value)}
    />
    {error && (
      <span className="field-error" id={`signup-${id}-error`} role="alert">
        {error}
      </span>
    )}
  </div>
);

function SignupForm() {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onChange = (id: keyof Fields, v: string) => {
    const next = { ...fields, [id]: v };
    setFields(next);
    // Re-validate live only after the first submit attempt, so users aren't nagged while typing.
    if (submitted) setErrors(validate(next));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const errs = validate(fields);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setFormError(null);
    try {
      const { needsConfirmation } = await signUp(fields.name, fields.email, fields.password);
      // Account first, then sign in: send the new user to the login page with their email filled in.
      await signOut();
      const params = new URLSearchParams({ created: needsConfirmation ? 'confirm' : '1', email: fields.email.trim().toLowerCase() || DEMO_EMAIL });
      router.push(`/login?${params}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create your account.');
      setBusy(false);
    }
  };

  return (
    <div className="card login-card glass-card">
      <div className="login-header">
        <LeafLogo />
        <h3>Create your account</h3>
        <p>Step 1 of 2. Create your account, then sign in to register your institute or accept an invitation.</p>
      </div>

      <form className="login-form" id="signup-form" noValidate onSubmit={onSubmit}>
        {formError && (
          <div className="auth-error" role="alert">
            {formError}
          </div>
        )}
        <Field id="name" label="Full Name / Designation" type="text" placeholder="Jane Doe" autoComplete="name" value={fields.name} error={errors.name} onChange={onChange} />
        <Field id="email" label="Email Address" type="email" placeholder="name@domain.com" autoComplete="email" value={fields.email} error={errors.email} onChange={onChange} />
        <Field id="password" label="Password" type="password" placeholder="At least 6 characters" autoComplete="new-password" value={fields.password} error={errors.password} onChange={onChange} />
        <Field id="confirm" label="Confirm Password" type="password" placeholder="Re-enter your password" autoComplete="new-password" value={fields.confirm} error={errors.confirm} onChange={onChange} />

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating account…' : 'Create Account'}
        </button>
      </form>

      <div className="login-footer-text">
        Already have an account? <Link href="/login">Sign in</Link>
      </div>
      <div className="signup-back">
        <Link href="/">← Back to home</Link>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <div className="home-page signup-page">
      <section className="login-section signup-section">
        <div className="container">
          <div className="login-wrapper">
            <Suspense fallback={null}>
              <SignupForm />
            </Suspense>
          </div>
        </div>
      </section>
    </div>
  );
}
