/*
 * DEMO ONLY: sample data for checking the UI before the database is connected.
 *
 * Everything demo-related lives in this folder. The app code only reads DEMO_MODE and calls the
 * functions below. To remove the demo: set DEMO_MODE to false (forms then validate like the Flutter
 * app and data is kept in localStorage), or delete this folder once Supabase is wired in.
 *
 * While DEMO_MODE is true:
 *   - nothing is saved: every page refresh starts signed out with empty data;
 *   - no form validation: empty fields are accepted, and Sign In works with any or no email/password;
 *   - blank institution fields are filled from DEMO_INSTITUTION, and the new institution gets the
 *     DEMO_TEAM members, so the Workspace and Team pages have content to look at;
 *   - every new account receives an invitation from DEMO_PARTNER (the "Join with Invite" tab).
 */

import type { Organization, Role, WorkspaceDb } from '@/lib/workspace';

export const DEMO_MODE = true;

/** Used when Sign In / Sign Up is submitted with an empty email. */
export const DEMO_ACCOUNT = { name: 'Demo User', email: 'demo@code2carbon.app' };

/** Fills any field left blank in the Create Institution form. */
export const DEMO_INSTITUTION: Omit<Organization, 'id' | 'createdBy' | 'createdAt'> = {
  name: 'Greenfield Institute of Technology',
  type: 'technical_campus',
  address: 'Survey No. 12, College Road, Akurdi',
  city: 'Pune',
  state: 'Maharashtra',
  country: 'India',
  pincode: '411044',
  contactEmail: 'info@greenfield.example.edu',
  contactPhone: '+91 98765 43210',
  website: 'https://greenfield.example.edu',
  campusArea: 42.5,
  builtUpArea: 68000,
  studentCount: 4200,
  facultyCount: 380,
  totalPopulation: 4650,
  latitude: '18.6492',
  longitude: '73.7707',
  elevation: '570',
  mapsLink: 'https://maps.google.com/?q=18.6492,73.7707',
  logo: null,
  photo: null,
  layoutName: null,
};

/** Staff added to every institution created in demo mode. Sign in with their email to see each role. */
export const DEMO_TEAM: { name: string; email: string; role: Exclude<Role, 'owner'>; active?: boolean }[] = [
  { name: 'Aarav Mehta', email: 'aarav@greenfield.example.edu', role: 'admin' },
  { name: 'Neha Kulkarni', email: 'neha@greenfield.example.edu', role: 'editor' },
  { name: 'Rohan Desai', email: 'rohan@greenfield.example.edu', role: 'viewer' },
  { name: 'Kavya Iyer', email: 'kavya@greenfield.example.edu', role: 'editor', active: false },
];

/** A pending invitation shown in the new institution's Team > Invitations tab. */
export const DEMO_PENDING_INVITE = { email: 'sustainability@greenfield.example.edu', role: 'viewer' as const };

/** Another institution that invites every new demo account (shown in "Join with Invite"). */
export const DEMO_PARTNER = {
  org: {
    ...DEMO_INSTITUTION,
    name: 'Sunrise College of Engineering',
    type: 'university',
    address: 'Plot 7, MIDC Area',
    city: 'Nashik',
    pincode: '422010',
    contactEmail: 'office@sunrise.example.edu',
    website: 'https://sunrise.example.edu',
    studentCount: 2600,
    facultyCount: 210,
    totalPopulation: 2900,
  },
  owner: { name: 'Priya Sharma', email: 'priya@sunrise.example.edu' },
  inviteRole: 'editor' as const,
};

/* ---------- Seeding (called from lib/workspace.ts only when DEMO_MODE is true) ---------- */

type Helpers = { uid: () => string; now: () => string };

const blank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

/** Returns the form values with every blank field replaced by the demo institution's value. */
export const fillDemoInstitution = <T extends Partial<typeof DEMO_INSTITUTION>>(input: T): T => {
  const out = { ...input } as Record<string, unknown>;
  for (const [k, v] of Object.entries(DEMO_INSTITUTION)) if (blank(out[k])) out[k] = v;
  return out as T;
};

const ensureAccount = (db: WorkspaceDb, name: string, email: string, h: Helpers) => {
  let acct = db.accounts.find((a) => a.email === email);
  if (!acct) {
    acct = { id: h.uid(), name, email, passwordHash: '', salt: '', createdAt: h.now() };
    db.accounts.push(acct);
  }
  return acct;
};

/** Adds the demo team, a pending invitation and some activity to a newly created institution. */
export const seedDemoTeam = (db: WorkspaceDb, orgId: string, ownerId: string, h: Helpers) => {
  for (const m of DEMO_TEAM) {
    const acct = ensureAccount(db, m.name, m.email, h);
    if (db.memberships.some((x) => x.orgId === orgId && x.userId === acct.id)) continue;
    db.memberships.push({ id: h.uid(), orgId, userId: acct.id, role: m.role, active: m.active ?? true, invitedBy: ownerId, joinedAt: h.now() });
    db.activity.push({ id: h.uid(), orgId, actorId: acct.id, message: `${m.name} accepted the invitation and joined as ${m.role}.`, at: h.now() });
  }
  db.invitations.push({
    id: h.uid(),
    orgId,
    email: DEMO_PENDING_INVITE.email,
    role: DEMO_PENDING_INVITE.role,
    tokenHash: `demo-${h.uid()}`,
    status: 'pending',
    invitedBy: ownerId,
    createdAt: h.now(),
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    acceptedAt: null,
  });
};

/** Gives a new account a pending invitation from the demo partner institution. */
export const seedDemoInvitation = (db: WorkspaceDb, email: string, h: Helpers) => {
  if (db.invitations.some((i) => i.email === email && i.status === 'pending')) return;
  const owner = ensureAccount(db, DEMO_PARTNER.owner.name, DEMO_PARTNER.owner.email, h);
  let org = db.orgs.find((o) => o.name === DEMO_PARTNER.org.name);
  if (!org) {
    org = { ...DEMO_PARTNER.org, id: h.uid(), createdBy: owner.id, createdAt: h.now() };
    db.orgs.push(org);
    const y = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1;
    db.periods.push({ id: h.uid(), orgId: org.id, name: `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`, startDate: `${y}-04-01`, endDate: `${y + 1}-03-31` });
    db.memberships.push({ id: h.uid(), orgId: org.id, userId: owner.id, role: 'owner', active: true, invitedBy: null, joinedAt: h.now() });
  }
  db.invitations.push({
    id: h.uid(),
    orgId: org.id,
    email,
    role: DEMO_PARTNER.inviteRole,
    tokenHash: `demo-${h.uid()}`,
    status: 'pending',
    invitedBy: owner.id,
    createdAt: h.now(),
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    acceptedAt: null,
  });
};
