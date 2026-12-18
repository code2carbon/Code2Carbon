'use client';

/*
 * Local workspace store — accounts, organizations, memberships and invitations.
 *
 * Stands in for the Supabase backend until the web app is wired to it. Every rule
 * mirrors the Flutter app's RPCs (App/code2carbon-app/supabase/migrations/):
 *   - createOrganization  ≈ institution + initial reporting period, creator becomes owner
 *   - createInvitation    ≈ create_staff_invitation  (owner → admin/editor/viewer, admin → editor/viewer,
 *                                                     single-use token, only its SHA-256 hash is stored)
 *   - acceptInvitation    ≈ accept_institution_invitation (signed-in email must match the invite)
 *   - pendingInvitesFor   ≈ get_my_pending_invitations
 * State lives in localStorage, so it is per-browser and for demo use only.
 */

import { useSyncExternalStore } from 'react';
import { DEMO_ACCOUNT, DEMO_MODE, fillDemoInstitution, seedDemoInvitation, seedDemoTeam } from '@/demo/demo';

export { DEMO_MODE };

/* ---------- Roles & module permissions (ported from member_service.dart) ---------- */

export type Role = 'owner' | 'admin' | 'editor' | 'viewer';
export type InviteRole = Exclude<Role, 'owner'>;
export type Action = 'canView' | 'canCreate' | 'canUpdate' | 'canDelete';
export type Perm = Record<Action, boolean>;
export type Matrix = Record<string, Perm>;

export const MODULES: { key: string; label: string; group: string }[] = [
  { key: 'vehicles', label: 'Vehicles', group: 'Scope 1' },
  { key: 'generators', label: 'Diesel Generators', group: 'Scope 1' },
  { key: 'lpg', label: 'LPG Dining', group: 'Scope 1' },
  { key: 'energy', label: 'Electricity & Energy', group: 'Scope 2' },
  { key: 'paper', label: 'Paper Usage', group: 'Scope 3' },
  { key: 'solar', label: 'Solar PV Offsets', group: 'Offsets' },
  { key: 'trees', label: 'Native Tree Sinks', group: 'Offsets' },
  { key: 'waste', label: 'Waste Recycling', group: 'Offsets' },
  { key: 'reports', label: 'Reports & PDF', group: 'Workspace' },
  { key: 'attachments', label: 'Evidence Attachments', group: 'Workspace' },
  { key: 'members', label: 'Team & Members', group: 'Workspace' },
];

export const ACTIONS: { key: Action; label: string }[] = [
  { key: 'canView', label: 'View' },
  { key: 'canCreate', label: 'Create' },
  { key: 'canUpdate', label: 'Update' },
  { key: 'canDelete', label: 'Delete' },
];

export const ROLE_INFO: Record<Role, { title: string; desc: string }> = {
  owner: { title: 'Owner', desc: 'Full control of the organization workspace' },
  admin: { title: 'Admin', desc: 'Manages staff, reports and every emission ledger' },
  editor: { title: 'Editor', desc: 'Adds and updates entries in the calculator modules' },
  viewer: { title: 'Viewer', desc: 'Read-only access to dashboards, ledgers and reports' },
};

export const defaultPerm = (role: Role, module: string): Perm => {
  if (role === 'owner' || role === 'admin') return { canView: true, canCreate: true, canUpdate: true, canDelete: true };
  if (role === 'editor') {
    if (module === 'members') return { canView: true, canCreate: false, canUpdate: false, canDelete: false };
    return { canView: true, canCreate: true, canUpdate: true, canDelete: false };
  }
  return { canView: true, canCreate: false, canUpdate: false, canDelete: false };
};

export const defaultMatrix = (role: Role): Matrix =>
  Object.fromEntries(MODULES.map((m) => [m.key, defaultPerm(role, m.key)]));

export const inviteRolesFor = (actor: Role): InviteRole[] =>
  actor === 'owner' ? ['admin', 'editor', 'viewer'] : actor === 'admin' ? ['editor', 'viewer'] : [];

export const ORG_TYPES = [
  { value: 'university', label: 'University / College' },
  { value: 'school', label: 'School' },
  { value: 'research_institute', label: 'Research Institute' },
  { value: 'technical_campus', label: 'Technical / Engineering Campus' },
  { value: 'educational', label: 'Other Educational Institution' },
];

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Demo mode (demo/demo.ts): no validation, nothing saved, sample data. Off = Flutter-like validation. */
export const DEMO_EMAIL = DEMO_ACCOUNT.email;
const DEMO_NAME = DEMO_ACCOUNT.name;

/* ---------- Validators (ported from auth_service.dart, institution_service.dart, member_service.dart) ---------- */

type Check = string | null;

export const validateFullName = (v: string): Check => {
  const t = v.trim();
  if (!t) return 'Please enter your full name';
  if (t.length < 2) return 'Full name must be at least 2 characters';
  return null;
};

export const validateEmail = (v: string): Check => {
  const t = v.trim();
  if (!t) return 'Please enter your institutional email';
  if (!EMAIL_RE.test(t)) return 'Enter a valid email address';
  return null;
};

export const validatePassword = (v: string): Check => {
  if (!v) return 'Please enter your password';
  if (v.length < 6) return 'Password must be at least 6 characters';
  return null;
};

export const validateConfirmPassword = (v: string, password: string): Check => {
  if (!v) return 'Please confirm your password';
  if (v !== password) return 'Passwords do not match';
  return null;
};

export const validateRequiredName = (v: string, label = 'Name'): Check => {
  const t = v.trim();
  if (!t) return `${label} is required`;
  if (t.length < 2) return `${label} must be at least 2 characters`;
  return null;
};

export const validateOptionalEmail = (v: string): Check => {
  const t = v.trim();
  return t && !EMAIL_RE.test(t) ? 'Enter a valid email address' : null;
};

/** Largest values the app's Supabase columns hold: numeric(12, 2) areas and integer counts. */
const MAX_AREA = 9_999_999_999.99;
const MAX_COUNT = 2_147_483_647;

/** validateOptionalNonNegativeDouble / validateOptionalNonNegativeInt (institution_service.dart). */
export const validateOptionalNonNegative = (v: string, label: string, integer = false): Check => {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  if (integer && !(Number.isFinite(n) && Number.isInteger(n))) return `${label} must be a whole number`;
  if (!Number.isFinite(n)) return `${label} must be a valid number`;
  if (n < 0) return `${label} cannot be negative`;
  if (n > (integer ? MAX_COUNT : MAX_AREA)) return `${label} is too large`;
  return null;
};

/** The app's date pickers allow 2015 – 2040 (institution_onboarding_screen.dart). */
export const PERIOD_MIN_DATE = '2015-01-01';
export const PERIOD_MAX_DATE = '2040-12-31';

/** validatePeriodDates (institution_service.dart); the period table requires end_date > start_date. */
export const validatePeriodDates = (start: string, end: string): Check => {
  if (!start || !end) return 'Select both a start and an end date';
  if (start < PERIOD_MIN_DATE || end > PERIOD_MAX_DATE) return 'Dates must be between 2015 and 2040';
  if (end <= start) return 'Period end date must be after start date';
  return null;
};

export const validateInviteToken = (v: string): Check => {
  const t = v.trim();
  if (!t) return 'Invitation token is required';
  if (t.length < 16) return 'Enter the full invitation token';
  return null;
};

/** Throws the first validation error. Skipped entirely in demo mode. */
const check = (...results: Check[]) => {
  if (DEMO_MODE) return;
  const err = results.find(Boolean);
  if (err) fail(err);
};

/* ---------- Data model ---------- */

export type Account = { id: string; name: string; email: string; passwordHash: string; salt: string; createdAt: string };

export type Organization = {
  id: string;
  name: string;
  type: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  campusArea: number | null;
  builtUpArea: number | null;
  studentCount: number | null;
  facultyCount: number | null;
  totalPopulation: number | null;
  /* Institution details also used by the calculator's report (all optional). */
  latitude?: string;
  longitude?: string;
  elevation?: string;
  mapsLink?: string;
  logo?: string | null; // data URL
  photo?: string | null; // data URL
  layoutName?: string | null;
  createdBy: string;
  createdAt: string;
};

export type Period = { id: string; orgId: string; name: string; startDate: string; endDate: string };

export type Membership = {
  id: string;
  orgId: string;
  userId: string;
  role: Role;
  active: boolean;
  invitedBy: string | null;
  joinedAt: string;
};

export type InviteStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export type Invitation = {
  id: string;
  orgId: string;
  email: string;
  role: InviteRole;
  tokenHash: string;
  status: InviteStatus;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
};

export type Activity = { id: string; orgId: string; actorId: string; message: string; at: string };

export type WorkspaceDb = DB;

type DB = {
  v: 1;
  accounts: Account[];
  orgs: Organization[];
  periods: Period[];
  memberships: Membership[];
  invitations: Invitation[];
  overrides: Record<string, Matrix>; // keyed by membership id
  activity: Activity[];
  session: { userId: string } | null;
  activeOrg: Record<string, string>; // userId -> orgId
  activePeriod: Record<string, string>; // `${userId}:${orgId}` -> periodId
  resets: PasswordReset[]; // pending recovery codes (stand-in for Supabase recovery OTP emails)
};

type PasswordReset = { email: string; codeHash: string; expiresAt: string };

const KEY = 'c2c.workspace.v2'; // v1 held the old auto-created demo workspace
const EMPTY: DB = {
  v: 1,
  accounts: [],
  orgs: [],
  periods: [],
  memberships: [],
  invitations: [],
  overrides: {},
  activity: [],
  session: null,
  activeOrg: {},
  activePeriod: {},
  resets: [],
};

/* ---------- Store plumbing ---------- */

let cacheRaw: string | null | undefined;
let cacheDb: DB = EMPTY;
const listeners = new Set<() => void>();

/* In demo mode the store lives in memory only, so every page refresh starts signed out and empty. */
let memDb: DB = EMPTY;

const read = (): DB => {
  if (DEMO_MODE) return memDb;
  const raw = localStorage.getItem(KEY);
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try {
      cacheDb = raw ? { ...EMPTY, ...(JSON.parse(raw) as DB) } : EMPTY;
    } catch {
      cacheDb = EMPTY;
    }
  }
  return cacheDb;
};

const write = (mutate: (db: DB) => void) => {
  const db = structuredClone(read());
  mutate(db);
  if (DEMO_MODE) memDb = db;
  else localStorage.setItem(KEY, JSON.stringify(db));
  listeners.forEach((l) => l());
};

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
};

/** Snapshot of the store; `null` during server render and hydration. */
export const useDb = (): DB | null => useSyncExternalStore(subscribe, read, () => null);

/* ---------- Helpers ---------- */

export class WorkspaceError extends Error {}
const fail = (msg: string): never => {
  throw new WorkspaceError(msg);
};

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const norm = (email: string) => email.trim().toLowerCase();

const hex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

const randomHex = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));

const demoHelpers = { uid: () => uid(), now: () => now() };

const log = (db: DB, orgId: string, actorId: string, message: string) =>
  db.activity.push({ id: uid(), orgId, actorId, message, at: now() });

const nameOf = (db: DB, userId: string) => db.accounts.find((a) => a.id === userId)?.name ?? 'Someone';

const sessionUser = (db: DB) => {
  const id = db.session?.userId;
  return (id && db.accounts.find((a) => a.id === id)) || fail('Please sign in to continue.');
};

const activeMembership = (db: DB, userId: string, orgId: string) =>
  db.memberships.find((m) => m.orgId === orgId && m.userId === userId && m.active);

/** Marks pending invitations past their expiry as expired. */
const expireStale = (db: DB) => {
  const t = Date.now();
  db.invitations.forEach((i) => {
    if (i.status === 'pending' && Date.parse(i.expiresAt) <= t) i.status = 'expired';
  });
};

export const effectiveStatus = (inv: Invitation): InviteStatus =>
  inv.status === 'pending' && Date.parse(inv.expiresAt) <= Date.now() ? 'expired' : inv.status;

/**
 * Where to send a signed-in user, as in the Flutter main shell: anyone with an active membership
 * opens their workspace (whatever their role), and someone with no institution yet goes to onboarding.
 */
export const homePath = (db: DB | null) => {
  const id = db?.session?.userId;
  if (!db || !id) return '/signup';
  return db.memberships.some((m) => m.userId === id && m.active) ? '/workspace' : '/onboarding';
};

export const isOwner = (session: Session | null) => session?.active?.membership.role === 'owner';

/** Owners and Admins edit the institution profile and create reporting periods (`isAdminOrOwner`). */
export const canManageOrg = (session: Session | null) => {
  const r = session?.active?.membership.role;
  return r === 'owner' || r === 'admin';
};

/** The Team page is open to anyone whose permissions include viewing the `members` module. */
export const canViewTeam = (db: DB | null, session: Session | null) =>
  !!db && !!session?.active && permissionsFor(db, session.active.membership).members?.canView !== false;

/** `homePath` against the latest stored state (use right after signing in or up). */
export const homePathNow = () => homePath(read());

/** Accepts only same-site relative paths, so a `next` query parameter can't redirect off-site. */
export const safeNext = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

/* ---------- Derived views ---------- */

export type Session = {
  user: Account;
  memberships: (Membership & { org: Organization })[];
  active: { membership: Membership; org: Organization; period: Period | null; periods: Period[] } | null;
  /** Name of the institution the user last worked in, when that membership is no longer active. */
  lostAccess: string | null;
};

export const getSession = (db: DB | null): Session | null => {
  if (!db?.session) return null;
  const user = db.accounts.find((a) => a.id === db.session!.userId);
  if (!user) return null;
  const memberships = db.memberships
    .filter((m) => m.userId === user.id && m.active)
    .map((m) => ({ ...m, org: db.orgs.find((o) => o.id === m.orgId)! }))
    .filter((m) => m.org);
  const lastOrgId = db.activeOrg[user.id];
  const chosen = memberships.find((m) => m.orgId === lastOrgId) ?? memberships[0];
  const lostAccess =
    lastOrgId && !memberships.some((m) => m.orgId === lastOrgId)
      ? db.orgs.find((o) => o.id === lastOrgId)?.name ?? null
      : null;
  let active: Session['active'] = null;
  if (chosen) {
    // Newest first, like the Flutter period list (ordered by start_date desc).
    const periods = db.periods.filter((p) => p.orgId === chosen.orgId).sort((a, b) => b.startDate.localeCompare(a.startDate));
    const picked = periods.find((p) => p.id === db.activePeriod?.[`${user.id}:${chosen.orgId}`]) ?? periods[0] ?? null;
    active = { membership: chosen, org: chosen.org, period: picked, periods };
  }
  return { user, memberships, active, lostAccess };
};

export const permissionsFor = (db: DB, m: Membership): Matrix => db.overrides[m.id] ?? defaultMatrix(m.role);

export const pendingInvitesFor = (db: DB, email: string) =>
  db.invitations
    .filter((i) => i.email === norm(email) && effectiveStatus(i) === 'pending')
    .map((i) => ({ ...i, orgName: db.orgs.find((o) => o.id === i.orgId)?.name ?? 'Organization', inviterName: nameOf(db, i.invitedBy) }));

export const orgMembers = (db: DB, orgId: string) =>
  db.memberships
    .filter((m) => m.orgId === orgId)
    .map((m) => {
      const a = db.accounts.find((x) => x.id === m.userId);
      return { ...m, name: a?.name ?? 'Unknown user', email: a?.email ?? '' };
    });

export const orgInvitations = (db: DB, orgId: string) =>
  db.invitations
    .filter((i) => i.orgId === orgId)
    .map((i) => ({ ...i, status: effectiveStatus(i) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const orgActivity = (db: DB, orgId: string, limit = 12) =>
  db.activity
    .filter((a) => a.orgId === orgId)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);

/** Public preview of an invitation by its token (what the invite link page shows before sign-in). */
export const previewInvitation = async (token: string) => {
  const db = read();
  const hash = await sha256(token.trim());
  const inv = db.invitations.find((i) => i.tokenHash === hash);
  if (!inv) return null;
  return {
    orgId: inv.orgId,
    email: inv.email,
    role: inv.role,
    status: effectiveStatus(inv),
    expiresAt: inv.expiresAt,
    orgName: db.orgs.find((o) => o.id === inv.orgId)?.name ?? 'Organization',
    inviterName: nameOf(db, inv.invitedBy),
  };
};

/* ---------- Auth ---------- */

export const signUp = async (name: string, email: string, password: string) => {
  const e = norm(email) || (DEMO_MODE ? DEMO_EMAIL : '');
  if (DEMO_MODE) name = name.trim() || nameFromEmail(e);
  const existing = read().accounts.find((a) => a.email === e);
  if (existing && DEMO_MODE) {
    write((db) => {
      db.session = { userId: existing.id };
    });
    return;
  }
  check(validateFullName(name), validateEmail(e), validatePassword(password));
  if (existing) fail('An account with this email already exists. Please sign in.');
  const salt = randomHex(16);
  const passwordHash = await sha256(salt + password);
  write((db) => {
    const id = uid();
    db.accounts.push({ id, name: name.trim(), email: e, passwordHash, salt, createdAt: now() });
    db.session = { userId: id };
    if (DEMO_MODE) seedDemoInvitation(db, e, demoHelpers);
  });
};

const nameFromEmail = (email: string) => {
  if (email === DEMO_EMAIL) return DEMO_NAME;
  const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
  return local ? local.replace(/\b\w/g, (c) => c.toUpperCase()) : DEMO_NAME;
};

export const signIn = async (email: string, password: string) => {
  if (DEMO_MODE) {
    const e = norm(email) || DEMO_EMAIL;
    const salt = randomHex(16);
    const passwordHash = await sha256(salt + password);
    write((db) => {
      let acct = db.accounts.find((a) => a.email === e);
      if (!acct) {
        acct = { id: uid(), name: nameFromEmail(e), email: e, passwordHash, salt, createdAt: now() };
        db.accounts.push(acct);
        seedDemoInvitation(db, e, demoHelpers);
      }
      db.session = { userId: acct.id };
    });
    return;
  }
  check(validateEmail(email), validatePassword(password));
  const acct = read().accounts.find((a) => a.email === norm(email));
  if (!acct || (await sha256(acct.salt + password)) !== acct.passwordHash)
    fail('Invalid email or password. Please check your credentials.');
  write((db) => {
    db.session = { userId: acct!.id };
  });
};

export const signOut = () =>
  write((db) => {
    db.session = null;
  });

/* ---------- Password recovery (stand-in for Supabase resetPasswordForEmail + recovery OTP) ---------- */

const RESET_MINUTES = 60;

/**
 * Starts a password reset. The real app emails a recovery code; with no backend yet the code is
 * returned so the page can show it. Returns null when no account exists (the page shows the same
 * neutral message either way, so it does not reveal which emails are registered).
 */
export const requestPasswordReset = async (email: string) => {
  check(validateEmail(email));
  const e = norm(email) || (DEMO_MODE ? DEMO_EMAIL : '');
  if (!DEMO_MODE && !read().accounts.some((a) => a.email === e)) return null;
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  const codeHash = await sha256(code);
  write((db) => {
    db.resets = (db.resets ?? []).filter((r) => r.email !== e);
    db.resets.push({ email: e, codeHash, expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000).toISOString() });
  });
  return code;
};

/** Verifies the recovery code, sets the new password and signs the user in (verifyOTP + updateUser). */
export const resetPassword = async (email: string, code: string, newPassword: string) => {
  check(validateEmail(email));
  if (!DEMO_MODE && code.trim().length < 6) fail('Enter the recovery code from your email.');
  check(validatePassword(newPassword));
  const e = norm(email) || (DEMO_MODE ? DEMO_EMAIL : '');
  const codeHash = await sha256(code.trim());
  const reset = (read().resets ?? []).find((r) => r.email === e);
  if (!DEMO_MODE && (!reset || reset.codeHash !== codeHash || Date.parse(reset.expiresAt) <= Date.now()))
    fail('This reset link or code is invalid or has expired. Please request a new one.');
  const salt = randomHex(16);
  const passwordHash = await sha256(salt + newPassword);
  write((db) => {
    let acct = db.accounts.find((a) => a.email === e);
    if (!acct && DEMO_MODE) {
      acct = { id: uid(), name: nameFromEmail(e), email: e, passwordHash: '', salt: '', createdAt: now() };
      db.accounts.push(acct);
      seedDemoInvitation(db, e, demoHelpers);
    }
    if (!acct) return fail('Account not found.');
    Object.assign(acct, { salt, passwordHash });
    db.resets = db.resets.filter((r) => r.email !== e);
    db.session = { userId: acct.id };
  });
};

export const switchOrganization = (orgId: string) =>
  write((db) => {
    const u = sessionUser(db);
    if (!activeMembership(db, u.id, orgId)) fail('Selected institution membership is not active.');
    db.activeOrg[u.id] = orgId;
  });

/** Acknowledges the "access no longer active" notice by moving to an institution still available. */
export const dismissLostAccess = () =>
  write((db) => {
    const u = sessionUser(db);
    const next = db.memberships.find((m) => m.userId === u.id && m.active);
    if (next) db.activeOrg[u.id] = next.orgId;
    else delete db.activeOrg[u.id];
  });

/* ---------- Reporting periods (workspace_switcher_sheet.dart) ---------- */

export const switchPeriod = (periodId: string) =>
  write((db) => {
    const u = sessionUser(db);
    const p = db.periods.find((x) => x.id === periodId) ?? fail('Reporting period not found.');
    if (!activeMembership(db, u.id, p.orgId)) fail('Selected institution membership is not active.');
    db.activePeriod ??= {};
    db.activePeriod[`${u.id}:${p.orgId}`] = p.id;
  });

/** Owners and Admins add a reporting period; it becomes the active one. Periods may not overlap. */
export const createPeriod = (orgId: string, name: string, startDate: string, endDate: string) =>
  write((db) => {
    const u = sessionUser(db);
    const me = activeMembership(db, u.id, orgId);
    if (!me || (me.role !== 'owner' && me.role !== 'admin')) fail('Only Owners and Admins can create reporting periods.');
    check(validateRequiredName(name, 'Reporting period name'), validatePeriodDates(startDate, endDate));
    if (DEMO_MODE) {
      // Blank fields: the year after the latest period.
      const last = db.periods.filter((p) => p.orgId === orgId).map((p) => p.endDate).sort().at(-1);
      const y = last ? Number(last.slice(0, 4)) : new Date().getFullYear();
      startDate ||= `${y}-04-01`;
      endDate ||= `${y + 1}-03-31`;
      name = name.trim() || `FY ${startDate.slice(0, 4)}-${endDate.slice(2, 4)}`;
    } else {
      const clash = db.periods.find((p) => p.orgId === orgId && p.startDate <= endDate && startDate <= p.endDate);
      if (clash) fail(`This period overlaps "${clash.name}". Reporting periods cannot overlap.`);
    }
    const id = uid();
    db.periods.push({ id, orgId, name: name.trim(), startDate, endDate });
    db.activePeriod ??= {};
    db.activePeriod[`${u.id}:${orgId}`] = id;
    log(db, orgId, u.id, `${u.name} created reporting period ${name.trim()}.`);
  });

/* ---------- Organizations ---------- */

export type OrganizationInput = Omit<Organization, 'id' | 'createdBy' | 'createdAt'> & {
  periodName: string;
  periodStart: string;
  periodEnd: string;
};

export const createOrganization = (input: OrganizationInput) =>
  write((db) => {
    const u = sessionUser(db);
    if (DEMO_MODE) {
      const d = new Date();
      const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
      input = {
        ...fillDemoInstitution(input),
        periodName: input.periodName.trim() || `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`,
        periodStart: input.periodStart || `${y}-04-01`,
        periodEnd: input.periodEnd || `${y + 1}-03-31`,
      };
    } else {
      checkOrgFields(input);
      check(validateRequiredName(input.periodName, 'Reporting period name'), validatePeriodDates(input.periodStart, input.periodEnd));
    }
    const { periodName, periodStart, periodEnd, ...org } = input;
    const orgId = uid();
    db.orgs.push({ ...org, name: org.name.trim(), country: org.country.trim() || 'India', id: orgId, createdBy: u.id, createdAt: now() });
    db.periods.push({ id: uid(), orgId, name: periodName.trim(), startDate: periodStart, endDate: periodEnd });
    db.memberships.push({ id: uid(), orgId, userId: u.id, role: 'owner', active: true, invitedBy: null, joinedAt: now() });
    db.activeOrg[u.id] = orgId;
    log(db, orgId, u.id, `${u.name} registered ${org.name.trim()} and opened reporting period ${periodName.trim()}.`);
    if (DEMO_MODE) seedDemoTeam(db, orgId, u.id, demoHelpers);
  });

const numText = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

/** Same rules as the Flutter create/edit institution forms. */
const checkOrgFields = (o: Pick<Organization, 'name' | 'contactEmail' | 'campusArea' | 'builtUpArea' | 'studentCount' | 'facultyCount' | 'totalPopulation'>) =>
  check(
    validateRequiredName(o.name, 'Institution name'),
    validateOptionalEmail(o.contactEmail),
    validateOptionalNonNegative(numText(o.campusArea), 'Campus area'),
    validateOptionalNonNegative(numText(o.builtUpArea), 'Built-up area'),
    validateOptionalNonNegative(numText(o.studentCount), 'Students', true),
    validateOptionalNonNegative(numText(o.facultyCount), 'Faculty', true),
    validateOptionalNonNegative(numText(o.totalPopulation), 'Population', true),
  );

export type OrganizationPatch = Omit<Organization, 'id' | 'createdBy' | 'createdAt'>;

/** Edits the institution profile; Owners and Admins only (updateActiveInstitution in workspace_provider.dart). */
export const updateOrganization = (orgId: string, patch: OrganizationPatch) =>
  write((db) => {
    const u = sessionUser(db);
    const me = activeMembership(db, u.id, orgId);
    if (!me || (me.role !== 'owner' && me.role !== 'admin')) fail('Only Institution Owners and Admins can edit institution details.');
    checkOrgFields(patch);
    const org = db.orgs.find((o) => o.id === orgId) ?? fail('Institution not found.');
    // App (_saveCloudProfile): a blank Total Population becomes Students + Faculty when either is
    // given, otherwise the saved population is kept.
    const totalPopulation =
      patch.totalPopulation ??
      (patch.studentCount !== null || patch.facultyCount !== null
        ? (patch.studentCount ?? 0) + (patch.facultyCount ?? 0)
        : org.totalPopulation);
    Object.assign(org, {
      ...patch,
      totalPopulation,
      name: patch.name.trim() || org.name,
      country: patch.country.trim() || 'India',
    });
    log(db, orgId, u.id, `${u.name} updated the institution profile.`);
  });

/* ---------- Invitations ---------- */

/** Creates an invitation and returns the raw token. Only its hash is stored, so it cannot be shown again. */
export const createInvitation = async (orgId: string, email: string, role: InviteRole, days: number) => {
  const token = randomHex(24);
  const tokenHash = await sha256(token);
  write((db) => {
    const u = sessionUser(db);
    const me = activeMembership(db, u.id, orgId);
    if (!me || !inviteRolesFor(me.role).includes(role)) fail(`You do not have permission to invite a ${role}.`);
    const e = norm(email) || (DEMO_MODE ? `staff${db.invitations.length + 1}@example.edu` : '');
    if (!DEMO_MODE && !EMAIL_RE.test(e)) fail('Please enter a valid staff email address.');
    if (orgMembers(db, orgId).some((m) => m.email === e && m.active)) fail('This person is already an active member of the organization.');
    expireStale(db);
    if (db.invitations.some((i) => i.orgId === orgId && i.email === e && i.status === 'pending'))
      fail('A pending invitation already exists for this email. Revoke it first to send a new one.');
    const span = Math.min(Math.max(Math.round(days) || 7, 1), 30);
    db.invitations.push({
      id: uid(),
      orgId,
      email: e,
      role,
      tokenHash,
      status: 'pending',
      invitedBy: u.id,
      createdAt: now(),
      expiresAt: new Date(Date.now() + span * 86_400_000).toISOString(),
      acceptedAt: null,
    });
    log(db, orgId, u.id, `${u.name} invited ${e} as ${ROLE_INFO[role].title}.`);
  });
  return token;
};

/**
 * Accepts an invitation, by link token or (for invites already addressed to the signed-in email) by id.
 * The signed-in account's email must match the invited email either way.
 */
export const acceptInvitation = async (ref: { token: string } | { id: string }) => {
  if ('token' in ref) check(validateInviteToken(ref.token));
  const hash = 'token' in ref ? await sha256(ref.token.trim()) : null;
  let orgName = '';
  write((db) => {
    const u = sessionUser(db);
    expireStale(db);
    let inv = db.invitations.find((i) => (hash ? i.tokenHash === hash : i.id === (ref as { id: string }).id));
    // Demo: an empty or unknown token accepts the first invitation waiting for this account.
    if (!inv && DEMO_MODE && hash) inv = db.invitations.find((i) => i.email === u.email && i.status === 'pending');
    if (!inv) return fail('This invitation link is invalid.');
    if (inv.status === 'accepted') fail('This invitation has already been used.');
    if (inv.status === 'revoked') fail('This invitation has been revoked. Ask your organization for a new one.');
    if (inv.status === 'expired') fail('This invitation has expired. Ask your organization for a new one.');
    if (inv.email !== u.email) fail(`This invitation was sent to ${inv.email}, but you are signed in as ${u.email}.`);

    const existing = db.memberships.find((m) => m.orgId === inv.orgId && m.userId === u.id);
    if (existing?.active) fail('You are already an active member of this organization.');
    if (existing) {
      Object.assign(existing, { role: inv.role, active: true, invitedBy: inv.invitedBy, joinedAt: now() });
      delete db.overrides[existing.id];
    } else {
      db.memberships.push({ id: uid(), orgId: inv.orgId, userId: u.id, role: inv.role, active: true, invitedBy: inv.invitedBy, joinedAt: now() });
    }
    inv.status = 'accepted';
    inv.acceptedAt = now();
    db.activeOrg[u.id] = inv.orgId;
    orgName = db.orgs.find((o) => o.id === inv.orgId)?.name ?? 'the organization';
    log(db, inv.orgId, u.id, `${u.name} accepted the invitation and joined as ${ROLE_INFO[inv.role].title}.`);
  });
  return orgName;
};

export const revokeInvitation = (invitationId: string) =>
  write((db) => {
    const u = sessionUser(db);
    const inv = db.invitations.find((i) => i.id === invitationId) ?? fail('Invitation not found.');
    const me = activeMembership(db, u.id, inv.orgId);
    if (!me || !(me.role === 'owner' || (me.role === 'admin' && inv.role !== 'admin'))) fail('You cannot revoke this invitation.');
    if (effectiveStatus(inv) !== 'pending') fail('Only pending invitations can be revoked.');
    inv.status = 'revoked';
    log(db, inv.orgId, u.id, `${u.name} revoked the invitation for ${inv.email}.`);
  });

/* ---------- Members ---------- */

/** Owners manage everyone but themselves; admins manage editors and viewers. */
export const canManage = (actor: Role, actorUserId: string, target: Membership) => {
  if (target.userId === actorUserId) return false;
  if (actor === 'owner') return true;
  return actor === 'admin' && (target.role === 'editor' || target.role === 'viewer');
};

const managedTarget = (db: DB, membershipId: string) => {
  const u = sessionUser(db);
  const target = db.memberships.find((m) => m.id === membershipId) ?? fail('Member not found.');
  const me = activeMembership(db, u.id, target.orgId);
  if (!me || !canManage(me.role, u.id, target)) fail('You do not have permission to manage this member.');
  return { u, me: me!, target };
};

export const changeRole = (membershipId: string, role: Role) =>
  write((db) => {
    const { u, me, target } = managedTarget(db, membershipId);
    if (role === 'owner' || (me.role === 'admin' && role === 'admin')) fail('You cannot assign that role.');
    if (target.role === role) return;
    target.role = role;
    delete db.overrides[target.id]; // role change resets custom module access
    log(db, target.orgId, u.id, `${u.name} changed ${nameOf(db, target.userId)}'s role to ${ROLE_INFO[role].title}.`);
  });

export const setMemberActive = (membershipId: string, active: boolean) =>
  write((db) => {
    const { u, target } = managedTarget(db, membershipId);
    target.active = active;
    log(db, target.orgId, u.id, `${u.name} ${active ? 'reactivated' : 'deactivated'} ${nameOf(db, target.userId)}.`);
  });

export const setPermissions = (membershipId: string, matrix: Matrix | null) =>
  write((db) => {
    const { u, target } = managedTarget(db, membershipId);
    if (matrix) db.overrides[target.id] = matrix;
    else delete db.overrides[target.id];
    log(db, target.orgId, u.id, `${u.name} ${matrix ? 'customised' : 'reset'} module access for ${nameOf(db, target.userId)}.`);
  });
