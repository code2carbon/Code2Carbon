'use client';

/*
 * Post sign-in onboarding. A signed-in user with no institute either:
 *   - creates an institution (becomes its Owner), using the same three sections as the Flutter app:
 *     Institution Details, Initial Reporting Period, Campus Scale & Population (plus web-only report extras), or
 *   - joins with an invite: one click on an invitation sent to their email, or by pasting an invitation token.
 * Static for now: validated like the Flutter app, but stored in this browser only (lib/workspace.ts).
 */

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DEMO_MODE,
  ROLE_INFO,
  acceptInvitation,
  createOrganization,
  getSession,
  homePathNow,
  pendingInvitesFor,
  useDb,
  validateInviteToken,
} from '@/lib/workspace';
import { AppNavbar, Gate, Hero, I, Icon, RoleBadge, fmtDate } from '@/components/workspace-ui';
import InstitutionForm from '@/components/InstitutionForm';
import '../team/team-ui.css';
import '../workspace-ui.css';

export default function OnboardingPage() {
  const db = useDb();
  const session = getSession(db);

  if (!db) return <Shell />;
  if (!session)
    return (
      <Shell>
        <Gate
          icon={I.lock}
          title="Sign in to continue"
          message="Create an account or sign in to register your institute or accept an invitation."
          action={
            <div className="tm-modal-foot">
              <Link className="tm-btn tm-btn-outline" href="/login?next=/onboarding">Sign in</Link>
              <Link className="tm-btn tm-btn-primary" href="/signup">Create account</Link>
            </div>
          }
        />
      </Shell>
    );

  return (
    <Shell>
      <Onboarding
        key={session.user.id}
        email={session.user.email}
        invites={pendingInvitesFor(db, session.user.email)}
        hasOrg={!!session.active}
        lostAccess={session.active ? null : session.lostAccess}
      />
    </Shell>
  );
}

const Shell = ({ children }: { children?: ReactNode }) => (
  <>
    <AppNavbar current="onboarding" />
    <div className="team-page">{children}</div>
  </>
);

function Onboarding({
  email,
  invites,
  hasOrg,
  lostAccess,
}: {
  email: string;
  invites: ReturnType<typeof pendingInvitesFor>;
  hasOrg: boolean;
  lostAccess: string | null;
}) {
  const router = useRouter();
  const [path, setPath] = useState<'create' | 'join'>(invites.length ? 'join' : 'create');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const accept = async (ref: { id: string } | { token: string }) => {
    const tokenErr = 'token' in ref && !DEMO_MODE ? validateInviteToken(ref.token) : null;
    if (tokenErr) {
      setError(tokenErr === 'Invitation token is required' ? 'Enter the invitation token from your institution owner or admin.' : tokenErr);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await acceptInvitation(ref);
      router.push('/workspace?joined=1');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not accept the invitation.');
      setBusy(false);
    }
  };

  return (
    <>
      <Hero label="Institute Setup" title={hasOrg ? 'Invitations & Institutes' : 'Set Up Your Institute'}>
        Signed in as <strong>{email}</strong>. Register your institute, or accept an invitation sent to your email.
      </Hero>

      <section className="tm-content">
        <div className="container">
          <div className="tm-stack ws-narrow" style={{ maxWidth: 820 }}>
            {lostAccess && (
              <div className="tm-alert" role="status">
                <Icon d={I.info} /> Your access to {lostAccess} is no longer active. Create an institution or join another one with an invite.
              </div>
            )}
            {hasOrg && (
              <div className="tm-info">
                <Icon d={I.info} /> You already belong to an institute. <Link href={homePathNow()}>Continue to your work</Link>
              </div>
            )}

            <div className="ws-paths" role="tablist" aria-label="How do you want to start?">
              <button role="tab" aria-selected={path === 'create'} className={`ws-path${path === 'create' ? ' active' : ''}`} onClick={() => setPath('create')}>
                <span className="ws-path-icon"><Icon d={I.building} size={20} /></span>
                <strong>Create Institution</strong>
                <span>Fill in the institution details once. You become its Owner and can invite staff.</span>
              </button>
              <button role="tab" aria-selected={path === 'join'} className={`ws-path${path === 'join' ? ' active' : ''}`} onClick={() => setPath('join')}>
                <span className="ws-path-icon"><Icon d={I.mail} size={20} /></span>
                <strong>Join with Invite {invites.length > 0 && <span className="tm-tab-count">{invites.length}</span>}</strong>
                <span>Your institute already uses Code2Carbon? Accept the invitation sent to you and start working.</span>
              </button>
            </div>

            {error && (
              <div className="tm-alert" role="alert">
                <Icon d={I.info} /> {error}
              </div>
            )}

            {path === 'join' ? (
              <JoinCard email={email} invites={invites} busy={busy} onAccept={accept} />
            ) : (
              <CreateCard email={email} onCreated={() => router.push('/workspace?created=1')} />
            )}
          </div>
        </div>
      </section>
    </>
  );
}

/* ---------- Invitations (sent by email; accept in one click) ---------- */

function JoinCard({
  email,
  invites,
  busy,
  onAccept,
}: {
  email: string;
  invites: ReturnType<typeof pendingInvitesFor>;
  busy: boolean;
  onAccept: (ref: { id: string } | { token: string }) => void;
}) {
  const [token, setToken] = useState('');
  return (
    <div className="tm-card">
      <div className="tm-card-head">
        <span className="tm-head-icon"><Icon d={I.mail} size={24} /></span>
        <div className="tm-head-titles">
          <h3>Your Invitations</h3>
          <p>Invitations sent to {email}.</p>
        </div>
      </div>

      {invites.length ? (
        invites.map((inv) => (
          <div key={inv.id} className="ws-invite">
            <div className="ws-invite-main">
              <strong>{inv.orgName}</strong>
              <span>
                <RoleBadge role={inv.role} /> {ROLE_INFO[inv.role].desc}
              </span>
              <span>
                Invited by {inv.inviterName} · expires {fmtDate(inv.expiresAt)}
              </span>
            </div>
            <button className="tm-btn tm-btn-primary" disabled={busy} onClick={() => onAccept({ id: inv.id })}>
              <Icon d={I.check} /> Accept &amp; Continue
            </button>
          </div>
        ))
      ) : (
        <p className="tm-note">
          No invitations for {email} yet. Ask your institute&apos;s account owner to send an invitation to this email
          address. It will appear here as soon as it is sent.
        </p>
      )}

      <form
        className="ws-form"
        onSubmit={(e) => {
          e.preventDefault();
          onAccept({ token });
        }}
      >
        <label className="tm-field">
          <span>Invitation Token</span>
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste secure invitation token" autoComplete="off" />
        </label>
        <button type="submit" className="tm-btn tm-btn-outline tm-btn-block" disabled={busy}>
          <Icon d={I.check} /> Accept &amp; Join Institution
        </button>
      </form>
    </div>
  );
}

/* ---------- Create Institution (shared form, same sections as the Flutter app) ---------- */

function CreateCard({ email, onCreated }: { email: string; onCreated: () => void }) {
  return (
    <div className="tm-card">
      <div className="tm-card-head">
        <span className="tm-head-icon"><Icon d={I.building} size={24} /></span>
        <div className="tm-head-titles">
          <h3>Institution Details</h3>
          <p>You will be assigned as Owner and an initial reporting period will be activated. You can edit these details later from your workspace.</p>
        </div>
      </div>
      <InstitutionForm
        defaultEmail={email}
        submitLabel="Create Institution & Open Workspace"
        onSubmit={(data) => {
          createOrganization(data);
          onCreated();
        }}
      />
    </div>
  );
}
