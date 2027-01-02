'use client';

/*
 * Institution Workspace Setup (institution_onboarding_screen.dart). A signed-in user with no institution
 * either creates one (and becomes its Owner) or joins one with an invitation token. Members open the same
 * page from the profile menu to join or create another institution.
 */

import { Suspense, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ROLE_INFO,
  acceptInvitation,
  createOrganization,
  homePathNow,
  pendingInvitesFor,
  refresh,
  validateInviteToken,
} from '@/lib/workspace';
import { AppNavbar, Hero, I, Icon, RoleBadge, fmtDate, useGuard } from '@/components/workspace-ui';
import InstitutionForm from '@/components/InstitutionForm';
import '../team/team-ui.css';
import '../workspace-ui.css';

export default function OnboardingPage() {
  const { db, session, blocked } = useGuard({ needOrg: false });
  if (blocked || !db || !session) return <Shell>{blocked}</Shell>;

  return (
    <Shell>
      <Suspense fallback={null}>
        <Onboarding
          key={session.user.id}
          email={session.user.email}
          invites={pendingInvitesFor(db, session.user.email)}
          hasOrg={!!session.active}
          lostAccess={session.active ? null : session.lostAccess}
        />
      </Suspense>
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
  const params = useSearchParams();
  const [path, setPath] = useState<'create' | 'join'>(params.get('tab') === 'join' || invites.length ? 'join' : 'create');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = (p: 'create' | 'join') => {
    setPath(p);
    setError(null);
    setNotice(null);
  };

  // An Owner or Admin may have re-activated this account in the meantime.
  const recheck = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    await refresh();
    if (!hasOrg && homePathNow() === '/workspace') return router.push('/workspace');
    setNotice(hasOrg ? 'Your memberships are up to date.' : `No active membership found for ${email}.`);
    setBusy(false);
  };

  const accept = async (token: string) => {
    setNotice(null);
    const tokenErr = validateInviteToken(token);
    if (tokenErr) {
      setError(tokenErr === 'Invitation token is required' ? 'Enter the invitation token from your institution owner or admin.' : tokenErr);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await acceptInvitation(token);
      router.push('/workspace?joined=1');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not accept the invitation.');
      setBusy(false);
    }
  };

  return (
    <>
      <Hero label={hasOrg ? 'New Institution Workspace' : 'Welcome'} title="Institution Workspace Setup">
        Signed in as <strong>{email}</strong>
        <br />
        Each institution has an isolated carbon ledger, staff roles, and reporting periods. Create a campus workspace or
        join an existing one.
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
                <Icon d={I.info} /> You already belong to an institution. <Link href="/workspace">Back to your workspace</Link>
              </div>
            )}

            <div className="ws-paths" role="tablist" aria-label="How do you want to start?">
              <button role="tab" aria-selected={path === 'create'} className={`ws-path${path === 'create' ? ' active' : ''}`} onClick={() => choose('create')}>
                <span className="ws-path-icon"><Icon d={I.building} size={20} /></span>
                <strong>Create Institution</strong>
                <span>Register your campus. You become its Owner.</span>
              </button>
              <button role="tab" aria-selected={path === 'join'} className={`ws-path${path === 'join' ? ' active' : ''}`} onClick={() => choose('join')}>
                <span className="ws-path-icon"><Icon d={I.mail} size={20} /></span>
                <strong>Join with Invite {invites.length > 0 && <span className="tm-tab-count">{invites.length}</span>}</strong>
                <span>Use the token from your institution Owner or Admin.</span>
              </button>
            </div>

            {error && (
              <div className="tm-alert" role="alert">
                <Icon d={I.info} /> {error}
              </div>
            )}

            {notice && (
              <div className="tm-info" role="status">
                <Icon d={I.info} /> {notice}
              </div>
            )}

            {path === 'join' ? (
              <JoinCard email={email} invites={invites} busy={busy} onAccept={accept} onRecheck={recheck} />
            ) : (
              <CreateCard email={email} onCreated={() => router.push('/workspace?created=1')} />
            )}
          </div>
        </div>
      </section>
    </>
  );
}

/* ---------- Join with an invitation token ---------- */

function JoinCard({
  email,
  invites,
  busy,
  onAccept,
  onRecheck,
}: {
  email: string;
  invites: ReturnType<typeof pendingInvitesFor>;
  busy: boolean;
  onAccept: (token: string) => void;
  onRecheck: () => void;
}) {
  const [token, setToken] = useState('');
  return (
    <div className="tm-card">
      <div className="tm-card-head">
        <span className="tm-head-icon"><Icon d={I.mail} size={24} /></span>
        <div className="tm-head-titles">
          <h3>Join Existing Institution</h3>
          <p>Ask your institution Owner or Admin to send an invitation to {email}.</p>
        </div>
      </div>

      {invites.length > 0 && <p className="tm-note">Pending invitations for your account</p>}
      {invites.map((inv) => (
        <div key={inv.id} className="ws-invite">
          <div className="ws-invite-main">
            <strong>{inv.orgName}</strong>
            <span>
              <RoleBadge role={inv.role} /> {ROLE_INFO[inv.role].desc}
            </span>
            <span>Expires {fmtDate(inv.expiresAt)} · paste the token you received below to accept</span>
          </div>
        </div>
      ))}

      <form
        className="ws-form"
        onSubmit={(e) => {
          e.preventDefault();
          onAccept(token);
        }}
      >
        <label className="tm-field">
          <span>Invitation Token</span>
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste secure invitation token" autoComplete="off" spellCheck={false} />
        </label>
        <button type="submit" className="tm-btn tm-btn-primary tm-btn-block" disabled={busy}>
          <Icon d={I.check} /> Accept &amp; Join Institution
        </button>
        <button type="button" className="tm-btn tm-btn-outline tm-btn-block" disabled={busy} onClick={onRecheck}>
          <Icon d={I.reset} /> Re-check Active Memberships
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
          <p>You will be assigned as Owner and an initial reporting period will be activated.</p>
        </div>
      </div>
      <InstitutionForm
        defaultEmail={email}
        submitLabel="Create Institution & Open Workspace"
        onSubmit={async (data) => {
          await createOrganization(data);
          onCreated();
        }}
      />
    </div>
  );
}
