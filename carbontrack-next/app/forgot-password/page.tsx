'use client';

/*
 * Forgot password: emails a reset link (Supabase's default email has a link, not a code).
 * The link opens /reset-password, where the new password is chosen.
 */

import AuthCard, { EmailLinkForm } from '@/components/AuthCard';
import { requestPasswordReset } from '@/lib/workspace';

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password" intro="Enter the email you signed up with and we’ll send you a reset link.">
      <EmailLinkForm
        send={requestPasswordReset}
        submitLabel="Send Reset Link"
        sentMessage="We’ve sent you an email. Click the link in it to choose a new password."
      />
    </AuthCard>
  );
}
