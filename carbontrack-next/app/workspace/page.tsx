'use client';

/*
 * Signed-in landing page for every member of an organization, whatever their role (mirrors the
 * Flutter main shell: WorkspaceContextBar + WorkspaceSwitcherSheet + institution_profile_card).
 * Shows the active organization and reporting period, what the member can do, where to go next,
 * the organization profile (editable by Owners and Admins) and recent activity.
 */

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ACTIONS,
  MODULES,
  ORG_TYPES,
  ROLE_INFO,
  canManageOrg,
  canViewTeam,
  createPeriod,
  dismissLostAccess,
  getSession,
  orgActivity,
  orgInvitations,
  orgMembers,
  PERIOD_MAX_DATE,
  PERIOD_MIN_DATE,
  permissionsFor,
  switchOrganization,
  switchPeriod,
  useDb,
  type Period,
} from '@/lib/workspace';
import { AppNavbar, EmptyState, Gate, Hero, I, Icon, Modal, RoleBadge, fmtDate, timeAgo, useToast } from '@/components/workspace-ui';
import { ProfileFacts } from '@/components/InstitutionProfile';
import '../team/team-ui.css';
import '../workspace-ui.css';

/** Shows a one-time welcome toast after joining or registering (?joined=1 / ?created=1). */
const Welcome = ({ notify, orgName }: { notify: (m: string) => void; orgName: string }) => {
  const params = useSearchParams();
  const router = useRouter();
  const joined = params.get('joined');
  const created = params.get('created');
  useEffect(() => {
    if (!joined && !created) return;
    notify(joined ? `Welcome to ${orgName}!` : `${orgName} is registered. Invite your staff next.`);
    router.replace('/workspace');
  }, [joined, created, orgName, notify, router]);
  return null;
};

export default function WorkspacePage() {
  const db = useDb();
  const router = useRouter();
  const session = getSession(db);
  const { notify, toastView } = useToast();
  const [dialog, setDialog] = useState<'periods' | null>(null);
  const noOrg = !!session && !session.active;

  useEffect(() => {
    if (noOrg) router.replace('/onboarding');
  }, [noOrg, router]);

  if (!db || noOrg) return <><AppNavbar current="workspace" /><div className="team-page" /></>;
  if (!session?.active)
    return (
      <>
        <AppNavbar current="workspace" />
        <div className="team-page">
          <Gate
            icon={I.lock}
            title="Sign in to your workspace"
            message="Your organization's workspace is available after you sign in."
            action={<Link className="tm-btn tm-btn-primary" href="/login?next=/workspace">Sign in</Link>}
          />
        </div>
      </>
    );

  const { user, memberships, active, lostAccess } = session;
  const { org, membership, period, periods } = active;
  const role = membership.role;
  const perms = permissionsFor(db, membership);
  const custom = !!db.overrides[membership.id];
  const canInvite = role === 'owner' || role === 'admin';
  const canEdit = canManageOrg(session);
  const showTeam = canViewTeam(db, session);
  const canWrite = MODULES.some((m) => perms[m.key].canCreate || perms[m.key].canUpdate);
  const members = orgMembers(db, org.id).filter((m) => m.active);
  const pending = orgInvitations(db, org.id).filter((i) => i.status === 'pending').length;
  const activity = orgActivity(db, org.id);
  const typeLabel = ORG_TYPES.find((t) => t.value === org.type)?.label ?? 'Organization';

  return (
    <>
      <Suspense fallback={null}>
        <Welcome notify={notify} orgName={org.name} />
      </Suspense>
      <AppNavbar current="workspace" />

      <div className="team-page">
        <Hero label="Your Workspace" title={`Welcome, ${user.name.split(' ')[0]}`}>
          You&apos;re working in <strong>{org.name}</strong> as {/^[aeiou]/i.test(role) ? 'an' : 'a'} {ROLE_INFO[role].title}.
        </Hero>

        <section className="tm-content">
          <div className="container">
            <div className="tm-stack">
              <div className="tm-context">
                <span className="tm-context-icon"><Icon d={I.building} size={22} /></span>
                <div className="tm-context-main">
                  <span className="tm-context-kicker">Active organization</span>
                  <h3>{org.name}</h3>
                </div>
                <div className="tm-context-meta">
                  <button type="button" className="ws-switch" onClick={() => setDialog('periods')} title="Switch or create a reporting period">
                    <Icon d={I.calendar} size={14} /> {period ? period.name : 'No reporting period'}
                  </button>
                  <span><Icon d={I.shield} size={15} /> Your role: <RoleBadge role={role} /></span>
                  {memberships.length > 1 && (
                    <select className="ws-switch" aria-label="Switch organization" value={org.id} onChange={(e) => switchOrganization(e.target.value)}>
                      {memberships.map((m) => (
                        <option key={m.orgId} value={m.orgId}>{m.org.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {lostAccess && (
                <div className="tm-alert" role="status">
                  <Icon d={I.info} />
                  <span>
                    Your membership for {lostAccess} became inactive, so you are now working in {org.name}.{' '}
                    <button type="button" className="tm-link-btn" onClick={dismissLostAccess}>Dismiss</button>
                  </span>
                </div>
              )}

              {role === 'owner' && members.length === 1 && pending === 0 && (
                <div className="tm-info">
                  <Icon d={I.userPlus} />
                  <span>
                    You&apos;re the only member so far. <Link href="/team?invite=1">Invite your staff</Link>. They just accept the
                    invite and land here, with no form to fill.
                  </span>
                </div>
              )}

              <div className="ws-grid">
                <div className="ws-col">
                  <div className="tm-card">
                    <div className="tm-card-head">
                      <span className="tm-head-icon"><Icon d={I.arrow} size={24} /></span>
                      <div className="tm-head-titles">
                        <h3>Continue</h3>
                        <p>Pick up where your organization left off.</p>
                      </div>
                    </div>
                    <div className="ws-quick">
                      <Link href="/calculator">
                        <span className="ws-quick-icon"><Icon d={I.calc} /></span>
                        <span className="ws-quick-text">
                          <strong>{canWrite ? 'Record emission data' : 'View emission data'}</strong>
                          <span>{canWrite ? 'Add or update entries in the carbon calculator' : 'Read-only access to the ledgers and totals'}</span>
                        </span>
                        <Icon d={I.arrow} size={16} />
                      </Link>
                      {showTeam && (
                        <Link href={canInvite ? '/team?invite=1' : '/team'}>
                          <span className="ws-quick-icon"><Icon d={canInvite ? I.userPlus : I.users} /></span>
                          <span className="ws-quick-text">
                            <strong>{canInvite ? 'Invite staff' : 'See your team'}</strong>
                            <span>
                              {members.length} active {members.length === 1 ? 'member' : 'members'}
                              {canInvite && pending ? ` · ${pending} pending ${pending === 1 ? 'invite' : 'invites'}` : ''}
                            </span>
                          </span>
                          <Icon d={I.arrow} size={16} />
                        </Link>
                      )}
                      <Link href="/onboarding">
                        <span className="ws-quick-icon"><Icon d={I.plus} /></span>
                        <span className="ws-quick-text">
                          <strong>Another organization</strong>
                          <span>Accept another invite or register a new organization</span>
                        </span>
                        <Icon d={I.arrow} size={16} />
                      </Link>
                    </div>
                  </div>

                  <div className="tm-card">
                    <div className="tm-card-head">
                      <span className="tm-head-icon tm-head-icon-teal"><Icon d={I.activity} size={24} /></span>
                      <div className="tm-head-titles">
                        <h3>Recent Activity</h3>
                        <p>What has happened in {org.name}.</p>
                      </div>
                    </div>
                    {activity.length ? (
                      <ul className="ws-feed">
                        {activity.map((a) => (
                          <li key={a.id}>
                            <span>{a.message}</span>
                            <time dateTime={a.at}>{timeAgo(a.at)}</time>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <EmptyState icon={I.activity} title="No activity yet" message="Changes made in this workspace will appear here." />
                    )}
                  </div>
                </div>

                <div className="ws-col">
                  <div className="tm-card">
                    <div className="tm-card-head">
                      <span className="tm-head-icon"><Icon d={I.shield} size={24} /></span>
                      <div className="tm-head-titles">
                        <h3>Your Access</h3>
                        <p>{ROLE_INFO[role].desc}.</p>
                      </div>
                    </div>
                    <div className="ws-role-line">
                      <RoleBadge role={role} />
                      {custom && <span className="tm-badge tm-badge-custom">CUSTOM ACCESS</span>}
                      <span>Joined {fmtDate(membership.joinedAt)}</span>
                    </div>
                    <ul className="ws-access">
                      {MODULES.map((mod) => {
                        const p = perms[mod.key];
                        return (
                          <li key={mod.key}>
                            <span className="ws-access-name">
                              <strong>{mod.label}</strong>
                              <span>{mod.group}</span>
                            </span>
                            <span className="tm-crud" title={ACTIONS.filter((a) => p[a.key]).map((a) => a.label).join(', ') || 'No access'}>
                              {ACTIONS.map((a) => (
                                <span key={a.key} className={p[a.key] ? 'on' : ''}>{a.label[0]}</span>
                              ))}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    <p className="tm-legend">V View · C Create · U Update · D Delete</p>
                  </div>

                  <div className="tm-card">
                    <div className="tm-card-head">
                      {org.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="ws-logo" src={org.logo} alt={`${org.name} logo`} />
                      ) : (
                        <span className="tm-head-icon tm-head-icon-teal"><Icon d={I.building} size={24} /></span>
                      )}
                      <div className="tm-head-titles">
                        <h3>Institution Profile</h3>
                        <p>{typeLabel}</p>
                      </div>
                      {canEdit && (
                        <Link href="/profile/edit" className="tm-btn tm-btn-outline ws-card-action">
                          <Icon d={I.edit} /> Edit
                        </Link>
                      )}
                    </div>
                    <ProfileFacts org={org} period={period} />
                    <p className="ws-link-row"><Link href="/profile">View full profile</Link></p>
                    {!canEdit && <p className="tm-note">Only Institution Owners and Admins can edit institution details.</p>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {dialog === 'periods' && (
          <PeriodsDialog
            orgId={org.id}
            periods={periods}
            activeId={period?.id ?? null}
            canCreate={canEdit}
            onClose={() => setDialog(null)}
            notify={notify}
          />
        )}

        {toastView}
      </div>
    </>
  );
}

/* ---------- Reporting periods (workspace_switcher_sheet.dart) ---------- */

function PeriodsDialog({
  orgId,
  periods,
  activeId,
  canCreate,
  onClose,
  notify,
}: {
  orgId: string;
  periods: Period[];
  activeId: string | null;
  canCreate: boolean;
  onClose: () => void;
  notify: (m: string, kind?: 'error') => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState<string | null>(null);

  const pick = (id: string) => {
    switchPeriod(id);
    notify(`Switched to ${periods.find((p) => p.id === id)?.name ?? 'the selected period'}.`);
    onClose();
  };

  const create = (e: FormEvent) => {
    e.preventDefault();
    try {
      createPeriod(orgId, name, start, end);
      notify(`Reporting period "${name.trim()}" created and activated.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the reporting period.');
    }
  };

  return (
    <Modal title="Reporting Period" subtitle="Switch the active period, or add a new one" onClose={onClose}>
      <ul className="ws-period-list">
        {periods.map((p) => (
          <li key={p.id}>
            <button type="button" className={p.id === activeId ? 'active' : ''} onClick={() => pick(p.id)} aria-pressed={p.id === activeId}>
              <span>
                <strong>{p.name}</strong>
                <br />
                <small>{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</small>
              </span>
              {p.id === activeId && <span className="tm-badge tm-status-accepted">ACTIVE</span>}
            </button>
          </li>
        ))}
      </ul>

      {canCreate ? (
        adding ? (
          <form className="ws-form" onSubmit={create} noValidate style={{ marginTop: 16 }}>
            {error && (
              <div className="tm-alert" role="alert">
                <Icon d={I.info} /> {error}
              </div>
            )}
            <label className="tm-field">
              <span>Period Name <em>*</em></span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. FY 2027-28" autoFocus />
            </label>
            <div className="ws-row">
              <label className="tm-field">
                <span>Start Date</span>
                <input type="date" min={PERIOD_MIN_DATE} max={PERIOD_MAX_DATE} value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
              <label className="tm-field">
                <span>End Date</span>
                <input type="date" min={PERIOD_MIN_DATE} max={PERIOD_MAX_DATE} value={end} onChange={(e) => setEnd(e.target.value)} />
              </label>
            </div>
            <div className="tm-modal-foot">
              <button type="button" className="tm-btn tm-btn-outline" onClick={() => setAdding(false)}>Cancel</button>
              <button type="submit" className="tm-btn tm-btn-primary"><Icon d={I.check} /> Create</button>
            </div>
          </form>
        ) : (
          <div className="tm-modal-foot">
            <button type="button" className="tm-btn tm-btn-primary" onClick={() => setAdding(true)}>
              <Icon d={I.plus} /> New Period
            </button>
          </div>
        )
      ) : (
        <p className="tm-note">Only Owners and Admins can create reporting periods.</p>
      )}
    </Modal>
  );
}
