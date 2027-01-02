'use client';

/*
 * Opened from the link in the sign-up email. Supabase signs the user in from the link; they then
 * continue to workspace setup (or their workspace, if they already have one).
 */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AuthCard, { EmailLinkForm } from '@/components/AuthCard';
import { emailLinkError, homePath, resendConfirmation, useDb } from '@/lib/workspace';

export default function ConfirmEmailPage() {
  const router = useRouter();
  const db = useDb();
  const confirmed = !!db?.session && !emailLinkError;
  const next = confirmed ? homePath(db) : null;

  useEffect(() => {
    if (next) router.replace(next);
  }, [next, router]);

  if (!db || confirmed)
    return <AuthCard title="Confirm your email" intro={confirmed ? 'Email confirmed. Opening your workspace…' : 'Checking your link…'} />;

  return (
    <AuthCard title="Confirm your email" intro="Enter your email and we’ll send you a new confirmation link.">
      <EmailLinkForm
        send={resendConfirmation}
        submitLabel="Send a new link"
        sentMessage="If this account still needs confirming, we’ve sent you an email. Click the link in it to continue."
        notice={
          emailLinkError
            ? 'This confirmation link has expired or was already used. If you have already confirmed your email, just sign in.'
            : 'To confirm your email, open this page from the link in your sign-up email.'
        }
      />
    </AuthCard>
  );
}
