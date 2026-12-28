'use client';

/*
 * Signed-in landing page for every member of an organization, whatever their role (mirrors the
 * Flutter main shell: WorkspaceContextBar + WorkspaceSwitcherSheet + institution_profile_card).
 * Shows the active institution and reporting period, key numbers, where to go next and recent
 * activity. The full profile lives on /profile and module access on /access.
 */

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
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
import { AppNavbar, Gate, Hero, I, Icon, Modal, fmtDate, timeAgo, useToast } from '@/components/workspace-ui';
import '../team/team-ui.css';
import TeamPanel, { type TeamTab } from '@/components/TeamPanel';
import '../workspace-ui.css';
import './workspace-page.css';

type Tab = 'overview' | 'team';

/**
 * Reads ?tab=team|members|invitations and ?invite=1 (links from the navbar, footer, old /team URLs),
 * applies them, then cleans the URL.
 */
const QueryTabs = ({ onTab, onTeamTab, onInvite }: { onTab: (t: Tab) => void; onTeamTab: (t: TeamTab) => void; onInvite: () => void }) => {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get('tab');
  const invite = params.get('invite');
  useEffect(() => {
    if (!tab && !invite) return;
    if (tab === 'overview') onTab('overview');
    if (tab === 'team' || tab === 'members' || tab === 'invitations' || invite) onTab('team');
    if (tab === 'members' || tab === 'invitations') onTeamTab(tab);
    if (invite) onInvite();
    router.replace('/workspace', { scroll: false });
  }, [tab, invite, onTab, onTeamTab, onInvite, router]);
  return null;
};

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
  const [tab, setTab] = useState<Tab>('overview');
  const [teamTab, setTeamTab] = useState<TeamTab>('members');
  const [inviteNonce, setInviteNonce] = useState(0);
  const requestInvite = useCallback(() => setInviteNonce((n) => n + 1), []);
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
  const canInvite = role === 'owner' || role === 'admin';
  const canEdit = canManageOrg(session);
  const showTeam = canViewTeam(db, session);
  const canWrite = MODULES.some((m) => perms[m.key].canCreate || perms[m.key].canUpdate);
  const members = orgMembers(db, org.id).filter((m) => m.active);
  const pending = orgInvitations(db, org.id).filter((i) => i.status === 'pending').length;
  const activity = orgActivity(db, org.id);
  const typeLabel = ORG_TYPES.find((t) => t.value === org.type)?.label ?? 'Organization';
  const place = [org.city, org.state, org.country].filter(Boolean).join(', ');
  const initials = org.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

  // Stat tiles
  const editable = MODULES.filter((m) => perms[m.key].canCreate || perms[m.key].canUpdate).length;
  const population =
    org.totalPopulation ?? (org.studentCount || org.facultyCount ? (org.studentCount ?? 0) + (org.facultyCount ?? 0) : null);
  const periodInfo = (() => {
    if (!period) return null;
    const start = new Date(period.startDate + 'T00:00:00');
    const end = new Date(period.endDate + 'T00:00:00');
    const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
    const today = new Date();
    const pct = Math.min(100, Math.max(0, ((today.getTime() - start.getTime()) / (end.getTime() - start.getTime())) * 100));
    const daysLeft = Math.ceil((end.getTime() - today.getTime()) / 86_400_000);
    const status = today < start ? 'Not started' : daysLeft < 0 ? 'Ended' : `${daysLeft} days left`;
    return { months, pct, status };
  })();

  const quick = [
    {
      href: '/calculator',
      icon: I.calc,
      tone: 'green',
      title: canWrite ? 'Record emission data' : 'View emission data',
      text: canWrite ? 'Add or update entries in the carbon calculator' : 'Read-only access to the ledgers and totals',
    },
    ...(showTeam
      ? [{
          href: canInvite ? '/workspace?tab=team&invite=1' : '/workspace?tab=team',
          icon: canInvite ? I.userPlus : I.users,
          tone: 'blue',
          title: canInvite ? 'Invite staff' : 'See your team',
          text: canInvite ? 'Send an invitation to a colleague' : 'Members of your institution',
        }]
      : []),
    {
      href: '/planner',
      icon: I.activity,
      tone: 'violet',
      title: 'Plan reductions',
      text: 'Explore actions that lower your footprint',
    },
    {
      href: '/onboarding',
      icon: I.plus,
      tone: 'amber',
      title: 'Another institution',
      text: 'Accept another invite or register a new one',
    },
  ];

  return (
    <>
      <Suspense fallback={null}>
        <Welcome notify={notify} orgName={org.name} />
        <QueryTabs onTab={setTab} onTeamTab={setTeamTab} onInvite={requestInvite} />
      </Suspense>
      <AppNavbar current="workspace" />

      <div className="team-page">
        <Hero label="Your Workspace" title={`Welcome, ${user.name.split(' ')[0]}`}>
          You&apos;re working in <strong>{org.name}</strong> as {/^[aeiou]/i.test(role) ? 'an' : 'a'} {ROLE_INFO[role].title}.
        </Hero>

        <section className="tm-content">
          <div className="container">
            <div className="wsp">
              {/* 1. Institution banner */}
              <div className="wsp-banner">
                <div className="wsp-banner-id">
                  {org.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="wsp-logo" src={org.logo} alt={`${org.name} logo`} />
                  ) : (
                    <span className="wsp-logo wsp-logo-initials" aria-hidden="true">{initials || 'C2C'}</span>
                  )}
                  <div className="wsp-banner-text">
                    <span className="wsp-kicker">Active institution</span>
                    <h2>{org.name}</h2>
                    <p>
                      <span>{typeLabel}</span>
                      {place && <span>{place}</span>}
                    </p>
                  </div>
                </div>
                <div className="wsp-banner-actions">
                  <button type="button" className="wsp-chip wsp-chip-btn" onClick={() => setDialog('periods')} title="Switch or create a reporting period">
                    <Icon d={I.calendar} size={15} /> {period ? period.name : 'No reporting period'}
                  </button>
                  <span className="wsp-chip">
                    <Icon d={I.shield} size={15} /> {ROLE_INFO[role].title}
                    {db.overrides[membership.id] && <em>custom</em>}
                  </span>
                  {memberships.length > 1 && (
                    <select
                      className="wsp-chip wsp-chip-select"
                      aria-label="Switch institution"
                      value={org.id}
                      onChange={(e) => void switchOrganization(e.target.value).catch(() => {})}
                    >
                      {memberships.map((m) => (
                        <option key={m.orgId} value={m.orgId}>{m.org.name}</option>
                      ))}
                    </select>
                  )}
                  {canEdit && (
                    <Link href="/profile/edit" className="wsp-chip wsp-chip-solid">
                      <Icon d={I.edit} size={15} /> Edit profile
                    </Link>
                  )}
                </div>
              </div>

              {lostAccess && (
                <div className="tm-alert" role="status">
                  <Icon d={I.info} />
                  <span>
                    Your membership for {lostAccess} became inactive, so you are now working in {org.name}.{' '}
                    <button type="button" className="tm-link-btn" onClick={() => void dismissLostAccess()}>Dismiss</button>
                  </span>
                </div>
              )}

              {role === 'owner' && members.length === 1 && pending === 0 && (
                <div className="tm-info">
                  <Icon d={I.userPlus} />
                  <span>
                    You&apos;re the only member so far. <Link href="/workspace?tab=team&invite=1">Invite your staff</Link>. They accept the
                    invite and land here, with no form to fill.
                  </span>
                </div>
              )}

              {showTeam && (
                <div className="wsp-tabs" role="tablist" aria-label="Workspace sections">
                  <button type="button" role="tab" aria-selected={tab === 'overview'} className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>
                    <Icon d={I.activity} size={16} /> Overview
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'team'} className={tab === 'team' ? 'active' : ''} onClick={() => setTab('team')}>
                    <Icon d={I.users} size={16} /> Team
                    <span className="wsp-tab-count">{members.length}</span>
                    {canInvite && pending > 0 && <span className="wsp-tab-count wsp-tab-count-warn" title="Pending invitations">{pending}</span>}
                  </button>
                </div>
              )}

              {tab === 'team' && showTeam ? (
                <TeamPanel tab={teamTab} onTab={setTeamTab} inviteNonce={inviteNonce} notify={notify} />
              ) : (
              <>
              {/* 2. Stat tiles */}
              <div className="wsp-row4">
                <button type="button" className="wsp-stat wsp-stat-green" onClick={() => setDialog('periods')}>
                  <span className="wsp-stat-icon"><Icon d={I.calendar} size={20} /></span>
                  <span className="wsp-stat-label">Reporting period</span>
                  <strong className="wsp-stat-value">{period ? period.name : 'None'}</strong>
                  {periodInfo ? (
                    <>
                      <span className="wsp-progress" aria-hidden="true"><span style={{ width: `${periodInfo.pct}%` }} /></span>
                      <span className="wsp-stat-sub">{periodInfo.months} months · {periodInfo.status}</span>
                    </>
                  ) : (
                    <span className="wsp-stat-sub">{canEdit ? 'Create one to start recording' : 'Ask an Owner or Admin to create one'}</span>
                  )}
                </button>

                <Link href={showTeam ? '/workspace?tab=team' : '/workspace'} className="wsp-stat wsp-stat-blue">
                  <span className="wsp-stat-icon"><Icon d={I.users} size={20} /></span>
                  <span className="wsp-stat-label">Team</span>
                  <strong className="wsp-stat-value">{members.length}</strong>
                  <span className="wsp-stat-sub">
                    active {members.length === 1 ? 'member' : 'members'}
                    {canInvite && pending ? ` · ${pending} pending` : ''}
                  </span>
                </Link>

                <Link href="/profile" className="wsp-stat wsp-stat-amber">
                  <span className="wsp-stat-icon"><Icon d={I.building} size={20} /></span>
                  <span className="wsp-stat-label">Campus population</span>
                  <strong className="wsp-stat-value">{population !== null ? population.toLocaleString('en-IN') : '—'}</strong>
                  <span className="wsp-stat-sub">
                    {org.studentCount !== null ? `${org.studentCount.toLocaleString('en-IN')} students` : 'Students not set'}
                    {org.facultyCount !== null ? ` · ${org.facultyCount.toLocaleString('en-IN')} staff` : ''}
                  </span>
                </Link>

                <Link href="/access" className="wsp-stat wsp-stat-violet">
                  <span className="wsp-stat-icon"><Icon d={I.shield} size={20} /></span>
                  <span className="wsp-stat-label">Your access</span>
                  <strong className="wsp-stat-value">
                    {editable}<small> / {MODULES.length}</small>
                  </strong>
                  <span className="wsp-stat-sub">modules you can edit · see details</span>
                </Link>
              </div>

              {/* 3. Quick actions */}
              <div className="wsp-section-title">
                <h3>Quick actions</h3>
              </div>
              <div className="wsp-row4">
                {quick.map((q) => (
                  <Link key={q.href} href={q.href} className={`wsp-action wsp-action-${q.tone}`}>
                    <span className="wsp-action-icon"><Icon d={q.icon} size={22} /></span>
                    <strong>{q.title}</strong>
                    <span>{q.text}</span>
                    <span className="wsp-action-go"><Icon d={I.arrow} size={16} /></span>
                  </Link>
                ))}
              </div>

              {/* 4. Activity */}
              <div className="tm-card wsp-card">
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
                  <div className="wsp-empty">
                    <span className="wsp-empty-icon"><Icon d={I.activity} size={20} /></span>
                    <span>
                      <strong>No activity yet</strong>
                      Changes made in this workspace will appear here.
                    </span>
                  </div>
                )}
              </div>
              </>
              )}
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

  const pick = async (id: string) => {
    await switchPeriod(id);
    notify(`Switched to ${periods.find((p) => p.id === id)?.name ?? 'the selected period'}.`);
    onClose();
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await createPeriod(orgId, name, start, end);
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
