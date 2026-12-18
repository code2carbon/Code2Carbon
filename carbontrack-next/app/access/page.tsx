'use client';

/*
 * My Access: what the signed-in member can do in the active institution, and how roles and
 * module permissions work (member_service.dart defaults, get_my_module_permissions).
 * Managing other members' access stays on the Team page.
 */

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ACTIONS,
  MODULES,
  ROLE_INFO,
  canViewTeam,
  defaultMatrix,
  getSession,
  inviteRolesFor,
  permissionsFor,
  useDb,
  type Matrix,
  type Role,
} from '@/lib/workspace';
import { AppNavbar, Gate, Hero, I, Icon, RoleBadge, fmtDate } from '@/components/workspace-ui';
import '../team/team-ui.css';
import '../workspace-ui.css';
import './access-ui.css';

const ROLES: Role[] = ['owner', 'admin', 'editor', 'viewer'];

/** Modules in the order of MODULES, grouped by scope. */
const GROUPS = MODULES.reduce<{ group: string; mods: typeof MODULES }[]>((acc, m) => {
  const g = acc.find((x) => x.group === m.group);
  if (g) g.mods.push(m);
  else acc.push({ group: m.group, mods: [m] });
  return acc;
}, []);

const count = (m: Matrix, key: (typeof ACTIONS)[number]['key']) => MODULES.filter((mod) => m[mod.key]?.[key]).length;

export default function AccessPage() {
  const db = useDb();
  const router = useRouter();
  const session = getSession(db);
  const noOrg = !!session && !session.active;

  useEffect(() => {
    if (noOrg) router.replace('/onboarding');
  }, [noOrg, router]);

  if (!db || noOrg) return <><AppNavbar current="access" /><div className="team-page" /></>;
  if (!session?.active)
    return (
      <>
        <AppNavbar current="access" />
        <div className="team-page">
          <Gate
            icon={I.lock}
            title="Sign in to see your access"
            message="Your module permissions are shown after you sign in."
            action={<Link className="tm-btn tm-btn-primary" href="/login?next=/access">Sign in</Link>}
          />
        </div>
      </>
    );

  const { org, membership } = session.active;
  const role = membership.role;
  const perms = permissionsFor(db, membership);
  const custom = !!db.overrides[membership.id];
  const invites = inviteRolesFor(role);

  return (
    <>
      <AppNavbar current="access" />
      <div className="team-page">
        <Hero label="My Access" title="What you can do">
          Your permissions in <strong>{org.name}</strong>, and how access works for every role.
        </Hero>

        <section className="tm-content">
          <div className="container">
            <div className="acc">
              {/* Summary */}
              <div className="acc-summary">
                <div className="acc-summary-id">
                  <span className="acc-summary-icon"><Icon d={I.shield} size={28} /></span>
                  <div>
                    <span className="acc-kicker">Your role</span>
                    <h2>
                      {ROLE_INFO[role].title}
                      {custom && <span className="acc-custom">Custom access</span>}
                    </h2>
                    <p>{ROLE_INFO[role].desc}. Joined {fmtDate(membership.joinedAt)}.</p>
                  </div>
                </div>
                <div className="acc-counts">
                  {ACTIONS.map((a) => (
                    <div key={a.key}>
                      <strong>{count(perms, a.key)}<small>/{MODULES.length}</small></strong>
                      <span>{a.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {custom && (
                <div className="tm-info">
                  <Icon d={I.sliders} />
                  <span>An Owner or Admin has customised your module access, so it differs from the {ROLE_INFO[role].title} defaults below.</span>
                </div>
              )}

              <div className="acc-grid">
                {/* Module permissions */}
                <div className="tm-card acc-card">
                  <div className="tm-card-head">
                    <span className="tm-head-icon"><Icon d={I.check} size={24} /></span>
                    <div className="tm-head-titles">
                      <h3>Module permissions</h3>
                      <p>What you can do in each part of the calculator and workspace.</p>
                    </div>
                  </div>
                  <div className="acc-matrix" role="table" aria-label="Your module permissions">
                    <div className="acc-matrix-head" role="row">
                      <span role="columnheader">Module</span>
                      {ACTIONS.map((a) => (
                        <span key={a.key} role="columnheader">{a.label}</span>
                      ))}
                    </div>
                    {GROUPS.map((g) => (
                      <div key={g.group} className="acc-matrix-group" role="rowgroup">
                        <span className="acc-group-name" role="row"><span role="cell">{g.group}</span></span>
                        {g.mods.map((mod) => (
                          <div key={mod.key} className="acc-matrix-row" role="row">
                            <span role="cell" className="acc-mod">{mod.label}</span>
                            {ACTIONS.map((a) => {
                              const on = !!perms[mod.key]?.[a.key];
                              return (
                                <span key={a.key} role="cell" className={`acc-tick${on ? ' on' : ''}`} aria-label={`${a.label}: ${on ? 'yes' : 'no'}`}>
                                  <Icon d={on ? I.check : I.x} size={14} />
                                </span>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* How access works */}
                <div className="tm-card acc-card">
                  <div className="tm-card-head">
                    <span className="tm-head-icon tm-head-icon-teal"><Icon d={I.info} size={24} /></span>
                    <div className="tm-head-titles">
                      <h3>How access works</h3>
                      <p>Default permissions for each role.</p>
                    </div>
                  </div>
                  <div className="acc-roles">
                    {ROLES.map((r) => {
                      const m = defaultMatrix(r);
                      return (
                        <div key={r} className={`acc-role${r === role ? ' mine' : ''}`}>
                          <div className="acc-role-top">
                            <RoleBadge role={r} />
                            {r === role && <span className="acc-you">You</span>}
                          </div>
                          <p>{ROLE_INFO[r].desc}.</p>
                          <div className="acc-role-counts">
                            {ACTIONS.map((a) => (
                              <span key={a.key}>
                                {a.label} <strong>{count(m, a.key)}</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <ul className="acc-rules">
                    <li>Owners invite Admins, Editors and Viewers; Admins invite Editors and Viewers.</li>
                    <li>Owners and Admins can give a member custom access per module on the Team page.</li>
                    <li>Changing a member&apos;s role resets their custom access to the role defaults.</li>
                    <li>Only Owners and Admins edit the institution profile and create reporting periods.</li>
                  </ul>
                  <div className="acc-card-foot">
                    {canViewTeam(db, session) ? (
                      <Link href="/workspace?tab=team" className="tm-btn tm-btn-outline">
                        <Icon d={I.users} /> {invites.length ? 'Manage team access' : 'View team'}
                      </Link>
                    ) : null}
                    <Link href="/workspace" className="tm-btn tm-btn-primary">
                      Back to workspace <Icon d={I.arrow} />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
