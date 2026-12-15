'use client';

/* Read-only views of an institution's profile, shared by the Workspace and Profile pages. */

import type { Organization, Period } from '@/lib/workspace';
import { fmtDate } from '@/components/workspace-ui';

/* ---------- Institution profile (read view of institution_profile_card.dart) ---------- */

export const show = (v: string | number | null | undefined, unit = '') =>
  v === null || v === undefined || v === '' ? '—' : `${typeof v === 'number' ? v.toLocaleString('en-IN') : v}${unit}`;

export function ProfileFacts({ org, period }: { org: Organization; period: Period | null }) {
  const place = [org.city, org.state, org.pincode, org.country].filter(Boolean).join(', ');
  return (
    <dl className="ws-profile">
      <div><dt>Address</dt><dd>{[org.address, place].filter(Boolean).join(', ') || '—'}</dd></div>
      <div><dt>Contact Email</dt><dd>{show(org.contactEmail)}</dd></div>
      <div><dt>Contact Phone</dt><dd>{show(org.contactPhone)}</dd></div>
      <div><dt>Website</dt><dd>{org.website ? <a href={org.website} target="_blank" rel="noreferrer">{org.website}</a> : '—'}</dd></div>
      <div><dt>Students</dt><dd>{show(org.studentCount)}</dd></div>
      <div><dt>Faculty / Staff</dt><dd>{show(org.facultyCount)}</dd></div>
      <div><dt>Population</dt><dd>{show(org.totalPopulation ?? (org.studentCount || org.facultyCount ? (org.studentCount ?? 0) + (org.facultyCount ?? 0) : null))}</dd></div>
      <div><dt>Campus Area</dt><dd>{show(org.campusArea, ' acres')}</dd></div>
      <div><dt>Built-up Area</dt><dd>{show(org.builtUpArea, ' m²')}</dd></div>
      {period && (
        <div><dt>Reporting Period</dt><dd>{period.name} · {fmtDate(period.startDate)} – {fmtDate(period.endDate)}</dd></div>
      )}
    </dl>
  );
}

