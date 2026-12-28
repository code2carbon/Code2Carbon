'use client';

/*
 * Edit Institution Profile: a dedicated page (opened from /profile or the workspace), styled like
 * the Profile page: same banner, then each form section as a numbered card and a sticky save bar.
 * Owners and Admins only, matching updateActiveInstitution in the Flutter workspace_provider.dart.
 */

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ORG_TYPES, ROLE_INFO, canManageOrg, getSession, updateOrganization, useDb } from '@/lib/workspace';
import { AppNavbar, Gate, I, Icon } from '@/components/workspace-ui';
import InstitutionForm from '@/components/InstitutionForm';
import '../../team/team-ui.css';
import '../../workspace-ui.css';
import '../profile-ui.css';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

const Shell = ({ children }: { children?: ReactNode }) => (
  <>
    <AppNavbar current="profile" solid />
    <div className="team-page">{children}</div>
  </>
);

export default function EditProfilePage() {
  const db = useDb();
  const router = useRouter();
  const session = getSession(db);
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
          title="Sign in to edit your profile"
          message="Institution details can be edited after you sign in."
          action={<Link className="tm-btn tm-btn-primary" href="/login?next=/profile/edit">Sign in</Link>}
        />
      </Shell>
    );
  if (!canManageOrg(session))
    return (
      <Shell>
        <Gate
          icon={I.lock}
          title="Only Owners and Admins can edit"
          message="Only Institution Owners and Admins can edit institution details. Ask one of them if something needs to change."
          action={<Link className="tm-btn tm-btn-primary" href="/profile">Back to Profile</Link>}
        />
      </Shell>
    );

  const { org, membership } = session.active;
  const typeLabel = ORG_TYPES.find((t) => t.value === org.type)?.label ?? 'Educational Institution';
  const place = [org.city, org.state, org.country].filter(Boolean).join(', ');

  return (
    <Shell>
      <section className="tm-content pf-page">
        <div className="container">
          <div className="tm-stack pf-edit-wrap">
            <Link href="/profile" className="pf-back">
              <span aria-hidden="true">←</span> Back to Profile
            </Link>

            {/* Same banner as the Profile page, without the stats strip */}
            <div className="pf-cover pf-cover-compact" style={org.photo ? { ['--pf-photo' as string]: `url(${org.photo})` } : undefined}>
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
                  <span className="pf-pill">Edit Profile</span>
                  <h1>{org.name}</h1>
                  <p className="pf-place">
                    <span>{typeLabel}</span>
                    {place && (
                      <>
                        <span className="pf-dot" aria-hidden="true">•</span>
                        <span>{place}</span>
                      </>
                    )}
                  </p>
                  <div className="pf-chips">
                    <span><Icon d={I.shield} size={15} /> Editing as {ROLE_INFO[membership.role].title}</span>
                    <span><Icon d={I.users} size={15} /> Changes apply to everyone in this workspace</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pf-edit-form">
              <InstitutionForm
                key={org.id}
                org={org}
                submitLabel="Save Changes"
                onCancel={() => router.push('/profile')}
                onSubmit={async (data) => {
                  // eslint-disable-next-line @typescript-eslint/no-unused-vars
                  const { periodName, periodStart, periodEnd, ...patch } = data;
                  await updateOrganization(org.id, patch);
                  router.push('/profile?saved=1');
                }}
              />
            </div>
          </div>
        </div>
      </section>
    </Shell>
  );
}
