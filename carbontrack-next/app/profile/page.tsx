'use client';

/*
 * Profile: the signed-in user's account and their active institution, in one place.
 * Layout follows demo/Code2Carbon Institution Profile Dashboard.png. Owners and Admins edit the
 * institution on a dedicated page (/profile/edit), like the Flutter institution_profile_card.dart.
 */

import { Suspense, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ORG_TYPES, ROLE_INFO, canManageOrg, getSession, orgMembers, signOut, switchOrganization, useDb, type Role } from '@/lib/workspace';
import { AppNavbar, Gate, I, Icon, useToast } from '@/components/workspace-ui';
import { show } from '@/components/InstitutionProfile';
import '../team/team-ui.css';
import '../workspace-ui.css';
import './profile-ui.css';

/* Icons used only on this page (24×24 stroke paths, same style as workspace-ui). */
const P = {
  pin: <><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="10" r="2.6" /></>,
  cap: <><path d="M22 9 12 4 2 9l10 5 10-5z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5" /></>,
  bank: <><path d="M3 9.5 12 4l9 5.5" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" /><path d="M3 20h18" /></>,
  area: <><rect x="3" y="3" width="18" height="18" rx="1.5" /><path d="M3 9h3M3 15h3M18 9h3M18 15h3M9 3v3M15 3v3M9 18v3M15 18v3" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  ext: <><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
  chevron: <polyline points="9 6 15 12 9 18" />,
};

const ACCESS: Record<Role, string> = { owner: 'Full Access', admin: 'Full Access', editor: 'Edit Access', viewer: 'Read Only' };

const monthYear = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** 18.6492 → "18.6492° N" (longitude: E/W). Non-numeric input is shown as typed. */
const coord = (v: string | undefined, pos: string, neg: string) => {
  const n = Number(v);
  if (!v || !v.trim()) return '—';
  return Number.isFinite(n) ? `${Math.abs(n)}° ${n >= 0 ? pos : neg}` : v;
};

/** One "LABEL   value" row of the details lists. */
const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="pf-row">
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

/** One-time toast after saving the edit page (?saved=1). */
const Saved = ({ notify }: { notify: (m: string) => void }) => {
  const params = useSearchParams();
  const router = useRouter();
  const saved = params.get('saved');
  useEffect(() => {
    if (!saved) return;
    notify('Institution profile updated.');
    router.replace('/profile');
  }, [saved, notify, router]);
  return null;
};

const Shell = ({ children }: { children?: ReactNode }) => (
  <>
    <AppNavbar current="profile" solid />
    <div className="team-page">{children}</div>
  </>
);

export default function ProfilePage() {
  const db = useDb();
  const router = useRouter();
  const session = getSession(db);
  const { notify, toastView } = useToast();
  const noOrg = !!session && !session.active;

  useEffect(() => {
    if (noOrg) router.replace('/onboarding');
  }, [noOrg, router]);

  if (!db || noOrg) return <Shell />;
  if (!session?.active)
    return (
      <Shell>
        <Gate
          icon={I.lock}
          title="Sign in to see your profile"
          message="Your profile and your institution's details are available after you sign in."
          action={<Link className="tm-btn tm-btn-primary" href="/login?next=/profile">Sign in</Link>}
        />
      </Shell>
    );

  const { user, memberships, active } = session;
  const { org, membership, period } = active;
  const role = membership.role;
  const canEdit = canManageOrg(session);
  const typeLabel = ORG_TYPES.find((t) => t.value === org.type)?.label ?? 'Educational Institution';
  const place = [org.city, org.state, org.country].filter(Boolean).join(', ');
  const fullAddress = [org.address, org.city, org.state, org.pincode, org.country].filter(Boolean).join(', ');
  const memberCount = orgMembers(db, org.id).filter((m) => m.active).length;
  const population =
    org.totalPopulation ?? (org.studentCount || org.facultyCount ? (org.studentCount ?? 0) + (org.facultyCount ?? 0) : null);

  const logout = () => {
    signOut();
    router.push('/');
  };

  return (
    <Shell>
      <Suspense fallback={null}>
        <Saved notify={notify} />
      </Suspense>

      <section className="tm-content pf-page">
        <div className="container">
          <div className="tm-stack">
            {/* ---------- Cover ---------- */}
            <div className="pf-cover" style={org.photo ? { ['--pf-photo' as string]: `url(${org.photo})` } : undefined}>
              <div className="pf-identity">
                <span className="pf-logo">
                  {org.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={org.logo} alt={`${org.name} logo`} />
                  ) : (
                    initials(org.name)
                  )}
                </span>

                <div className="pf-title">
                  <span className="pf-pill">Institution Profile</span>
                  <h1>{org.name}</h1>
                  <p className="pf-place">
                    <Icon d={P.pin} size={17} />
                    <span>{typeLabel}</span>
                    {place && (
                      <>
                        <span className="pf-dot" aria-hidden="true">•</span>
                        <span>{place}</span>
                      </>
                    )}
                  </p>
                  <div className="pf-chips">
                    <span><Icon d={P.cap} size={15} /> {typeLabel}</span>
                    <span><Icon d={I.calendar} size={15} /> Reporting Period: {period ? period.name : '—'}</span>
                    <span><Icon d={I.users} size={15} /> Members: {memberCount}</span>
                  </div>
                </div>

              </div>

              {canEdit && (
                <Link href="/profile/edit" className="pf-edit-btn">
                  <Icon d={I.edit} size={15} /> Edit Profile
                </Link>
              )}

              <div className="pf-stats">
                <div><Icon d={P.cap} size={30} /><span><strong>{show(org.studentCount)}</strong><small>Students</small></span></div>
                <div><Icon d={I.users} size={30} /><span><strong>{show(org.facultyCount)}</strong><small>Faculty &amp; Staff</small></span></div>
                <div><Icon d={I.building} size={30} /><span><strong>{show(org.campusArea)}</strong><small>Campus Area (ac)</small></span></div>
                <div><Icon d={P.area} size={30} /><span><strong>{show(org.builtUpArea)}</strong><small>Built-up Area (m²)</small></span></div>
              </div>
            </div>

            {!canEdit && (
              <div className="tm-info">
                <Icon d={I.info} /> Only Institution Owners and Admins can edit institution details. You are {/^[aeiou]/i.test(role) ? 'an' : 'a'} {ROLE_INFO[role].title}.
              </div>
            )}

            {/* Two rows of equal-height cards: Details | Account, then Location | Institutions. */}
            <div className="pf-grid">
                <div className="tm-card pf-card pf-area-details">
                  <div className="pf-card-head">
                    <span className="pf-head-icon"><Icon d={P.bank} size={26} /></span>
                    <div>
                      <h3>Institution Details</h3>
                      <p>Contact, scale and the active reporting period.</p>
                    </div>
                    {canEdit && (
                      <Link href="/profile/edit" className="pf-outline-btn">
                        <Icon d={I.edit} size={15} /> Edit
                      </Link>
                    )}
                  </div>
                  <div className="pf-split">
                    <dl>
                      <Row label="Address">{fullAddress || '—'}</Row>
                      <Row label="Contact Email">{show(org.contactEmail)}</Row>
                      <Row label="Contact Phone">{show(org.contactPhone)}</Row>
                      <Row label="Website">
                        {org.website ? <a href={org.website} target="_blank" rel="noreferrer">{org.website.replace(/^https?:\/\//, '')}</a> : '—'}
                      </Row>
                      <Row label="Students">{show(org.studentCount)}</Row>
                    </dl>
                    <dl>
                      <Row label="Faculty / Staff">{show(org.facultyCount)}</Row>
                      <Row label="Total Population">{show(population)}</Row>
                      <Row label="Campus Area">{show(org.campusArea, ' acres')}</Row>
                      <Row label="Built-up Area">{show(org.builtUpArea, ' m²')}</Row>
                      <Row label="Reporting Period">{period ? period.name : '—'}</Row>
                    </dl>
                  </div>
                </div>

                <div className="tm-card pf-card pf-area-location">
                  <div className="pf-card-head">
                    <span className="pf-head-icon"><Icon d={P.pin} size={26} /></span>
                    <div>
                      <h3>Location &amp; Branding</h3>
                      <p>Shown in the generated carbon report.</p>
                    </div>
                  </div>
                  <div className="pf-split">
                    <dl>
                      <Row label="Latitude">{coord(org.latitude, 'N', 'S')}</Row>
                      <Row label="Longitude">{coord(org.longitude, 'E', 'W')}</Row>
                    </dl>
                    <dl>
                      <Row label="Elevation">{org.elevation ? `${org.elevation} m` : '—'}</Row>
                      <Row label="Map">
                        {org.mapsLink ? (
                          <a className="pf-map-link" href={org.mapsLink} target="_blank" rel="noreferrer">
                            <Icon d={P.ext} size={15} /> View on Google Maps
                          </a>
                        ) : (
                          '—'
                        )}
                      </Row>
                    </dl>
                  </div>
                  <div className="pf-assets">
                    <figure>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {org.logo ? <img src={org.logo} alt="College logo" /> : <span>No logo</span>}
                      <figcaption>College Logo</figcaption>
                    </figure>
                    <figure>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {org.photo ? <img src={org.photo} alt="Campus" /> : <span>No photo</span>}
                      <figcaption>Campus Photo</figcaption>
                    </figure>
                    <figure>
                      <span>{org.layoutName ? `📄 ${org.layoutName}` : 'No layout plan'}</span>
                      <figcaption>Layout Plan</figcaption>
                    </figure>
                  </div>
                </div>

                <div className="tm-card pf-card pf-area-account">
                  <div className="pf-user">
                    <span className="pf-avatar">{initials(user.name)}</span>
                    <div>
                      <h3>{user.name}</h3>
                      <p>{user.email}</p>
                    </div>
                  </div>
                  <dl className="pf-facts">
                    <div><dt><Icon d={P.user} size={17} /> Role</dt><dd>{ROLE_INFO[role].title}</dd></div>
                    <div><dt><Icon d={I.calendar} size={17} /> Member since</dt><dd>{monthYear(membership.joinedAt)}</dd></div>
                    <div><dt><Icon d={I.calendar} size={17} /> Account created</dt><dd>{monthYear(user.createdAt)}</dd></div>
                    <div><dt><Icon d={I.shield} size={17} /> Access</dt><dd>{ACCESS[role]}</dd></div>
                  </dl>
                  <div className="pf-actions">
                    <Link href="/forgot-password" className="pf-btn pf-btn-solid"><Icon d={I.lock} size={17} /> Change Password</Link>
                    <button type="button" className="pf-btn pf-btn-danger" onClick={logout}><Icon d={I.logout} size={17} /> Sign Out</button>
                  </div>
                </div>

                <div className="tm-card pf-card pf-area-orgs">
                  <div className="pf-card-head pf-card-head-plain">
                    <span className="pf-head-icon pf-head-icon-sm"><Icon d={I.users} size={22} /></span>
                    <div>
                      <h3>Your Institutions</h3>
                      <p>Switch the institution you are working in.</p>
                    </div>
                  </div>
                  <ul className="pf-orgs">
                    {memberships.map((m) => {
                      const current = m.orgId === org.id;
                      return (
                        <li key={m.id}>
                          <button type="button" className={current ? 'active' : ''} onClick={() => switchOrganization(m.orgId)} aria-pressed={current}>
                            <span className="pf-org-mark">
                              {m.org.logo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={m.org.logo} alt="" />
                              ) : (
                                initials(m.org.name)
                              )}
                            </span>
                            <span className="pf-org-name">
                              <strong>{m.org.name}</strong>
                              <span className={`pf-tag${current ? ' pf-tag-active' : ''}`}>{current ? 'Active Workspace' : ROLE_INFO[m.role].title}</span>
                            </span>
                            {current ? <span className="pf-role-pill">{ROLE_INFO[m.role].title}</span> : <Icon d={P.chevron} size={18} />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <Link href="/onboarding" className="pf-add-link">
                    <Icon d={I.plus} size={18} /> Create or Join Another Institution
                  </Link>
                </div>
            </div>
          </div>
        </div>
      </section>

      {toastView}
    </Shell>
  );
}
