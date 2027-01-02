'use client';

/*
 * Workspace store — accounts, institutions, memberships, reporting periods, invitations and
 * module permissions, backed by the Flutter app's Supabase project (same database, same rules).
 *
 *   Auth                     supabase.auth (signUp with full_name, signInWithPassword, email links)
 *   createOrganization       create_institution_with_period RPC (creator becomes Owner)
 *   updateOrganization       institutions update (Owner / Admin, RLS)
 *   createPeriod             reporting_periods insert (overlaps rejected by the database)
 *   members                  get_institution_members_details RPC, institution_members update
 *   permissions              get_my_module_permissions RPC, institution_member_permissions upsert/delete
 *   invitations              create_staff_invitation / accept_institution_invitation /
 *                            get_my_pending_invitations RPCs, institution_invitations
 *
 * Pages read a cached snapshot (`useDb`) that is reloaded from Supabase after sign-in and after
 * every change. Only UI choices (active institution / period) and the not-yet-uploaded logo,
 * campus photo and layout plan are kept in this browser.
 */

import { useSyncExternalStore } from 'react';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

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

/** Throws the first validation error. */
const check = (...results: Check[]) => {
  const err = results.find(Boolean);
  if (err) fail(err);
};

/* ---------- Data model ---------- */

export type Account = { id: string; name: string; email: string; createdAt: string };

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
  /* Kept in this browser until uploads go to the app's `institution-assets` storage bucket. */
  logo?: string | null; // data URL
  photo?: string | null; // data URL
  layoutName?: string | null;
  createdBy: string;
  createdAt: string;
};

export type PeriodStatus = 'draft' | 'active' | 'closed';

export type Period = { id: string; orgId: string; name: string; startDate: string; endDate: string; status: PeriodStatus };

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
  status: InviteStatus;
  invitedBy: string | null;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
};

/** An invitation waiting for the signed-in account (get_my_pending_invitations). */
export type PendingInvite = { id: string; orgId: string; orgName: string; role: InviteRole; expiresAt: string; createdAt: string };

export type WorkspaceDb = DB;

type DB = {
  accounts: Account[];
  orgs: Organization[];
  periods: Period[];
  memberships: Membership[];
  invitations: Invitation[];
  overrides: Record<string, Matrix>; // custom module access, keyed by membership id
  myPerms: Record<string, Matrix>; // effective permissions of the signed-in user, keyed by org id
  myInvites: PendingInvite[];
  session: { userId: string } | null;
  loadError: string | null; // memberships or periods could not be read, so "no institution" can't be assumed
  recovery: boolean; // signed in from a password-reset link that has not been used to set a password yet
  activeOrg: Record<string, string>; // userId -> orgId
  activePeriod: Record<string, string>; // `${userId}:${orgId}` -> periodId
};

const EMPTY: DB = {
  accounts: [],
  orgs: [],
  periods: [],
  memberships: [],
  invitations: [],
  overrides: {},
  myPerms: {},
  myInvites: [],
  session: null,
  loadError: null,
  recovery: false,
  activeOrg: {},
  activePeriod: {},
};

/* ---------- Supabase client ---------- */

let client: SupabaseClient | null = null;

/** The browser Supabase client for the app's project (also used by the calculator scripts). */
export const supabase = (): SupabaseClient => {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) fail('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.');
  client = createClient(url!, key!);
  return client;
};

/* ---------- Email links (sign-up confirmation, password reset) ---------- */

/**
 * True when this page was opened from an email link that Supabase rejected (expired or already used).
 * Supabase reports it in the address, e.g. `#error=access_denied&error_code=otp_expired`.
 */
export const emailLinkError =
  typeof window !== 'undefined' &&
  [window.location.hash.slice(1), window.location.search.slice(1)].some((part) => {
    const p = new URLSearchParams(part);
    return p.has('error_code') || p.has('error_description');
  });

/* User who opened a valid password-reset link in this tab. Kept in sessionStorage so that refreshing
   the page doesn't use up the link. */
const RECOVERY_KEY = 'c2c.recovery';
const setRecoveryUser = (userId: string | null) => {
  if (userId) sessionStorage.setItem(RECOVERY_KEY, userId);
  else sessionStorage.removeItem(RECOVERY_KEY);
};

/* ---------- Store plumbing ---------- */

let cacheDb: DB | null = null; // null until the first load finishes
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

let started = false;
let loadSeq = 0;
let currentUser: User | null = null;
let firstLoad: Promise<void> | null = null;
let resolveFirstLoad: (() => void) | null = null;

const start = () => {
  if (started || typeof window === 'undefined') return;
  started = true;
  firstLoad = new Promise((r) => (resolveFirstLoad = r));
  // INITIAL_SESSION fires right away; later events follow sign-in, sign-out and token refresh.
  // Supabase calls are deferred out of the callback, as the auth client requires.
  supabase().auth.onAuthStateChange((event, session) => {
    if (event === 'TOKEN_REFRESHED' && session?.user.id === currentUser?.id) return;
    currentUser = session?.user ?? null;
    if (event === 'PASSWORD_RECOVERY') setRecoveryUser(currentUser?.id ?? null);
    else if (event === 'SIGNED_OUT') setRecoveryUser(null);
    setTimeout(() => void reload(), 0);
  });
};

const read = (): DB | null => {
  start();
  return cacheDb;
};

const subscribe = (cb: () => void) => {
  start();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/** Snapshot of the store; `null` during server render and until the first load from Supabase. */
export const useDb = (): DB | null => useSyncExternalStore(subscribe, read, () => null);

/* Browser-only preferences: which institution / period is open, and the not-yet-uploaded assets. */
const PREF_ORG = (userId: string) => `c2c.activeOrg.${userId}`;
const PREF_PERIOD = (userId: string, orgId: string) => `c2c.activePeriod.${userId}.${orgId}`;
const ASSETS = (orgId: string) => `c2c.assets.${orgId}`;

const pref = (key: string) => (typeof window === 'undefined' ? null : localStorage.getItem(key));
const setPref = (key: string, value: string | null) => {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
};

type Assets = Pick<Organization, 'logo' | 'photo' | 'layoutName'>;
const readAssets = (orgId: string): Assets => {
  try {
    return JSON.parse(pref(ASSETS(orgId)) ?? '{}') as Assets;
  } catch {
    return {};
  }
};
const saveAssets = (orgId: string, a: Assets) => {
  try {
    setPref(ASSETS(orgId), JSON.stringify({ logo: a.logo ?? null, photo: a.photo ?? null, layoutName: a.layoutName ?? null }));
  } catch {
    // Images too large for this browser's storage: keep the institution saved without them.
  }
};

/* ---------- Row mapping ---------- */

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const numOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

const toOrg = (r: Row): Organization => ({
  id: str(r.id),
  name: str(r.name),
  type: str(r.institution_type) || 'educational',
  address: str(r.address),
  city: str(r.city),
  state: str(r.state),
  country: str(r.country) || 'India',
  pincode: str(r.pincode),
  contactEmail: str(r.contact_email),
  contactPhone: str(r.contact_phone),
  website: str(r.website),
  campusArea: numOrNull(r.campus_area),
  builtUpArea: numOrNull(r.built_up_area),
  studentCount: numOrNull(r.student_count),
  facultyCount: numOrNull(r.faculty_count),
  totalPopulation: numOrNull(r.total_population),
  createdBy: str(r.created_by),
  createdAt: str(r.created_at),
  ...readAssets(str(r.id)),
});

const toPeriod = (r: Row): Period => ({
  id: str(r.id),
  orgId: str(r.institution_id),
  name: str(r.name),
  startDate: str(r.start_date),
  endDate: str(r.end_date),
  status: str(r.status) as PeriodStatus,
});

const toInvite = (r: Row): Invitation => ({
  id: str(r.id),
  orgId: str(r.institution_id),
  email: str(r.email),
  role: str(r.role) as InviteRole,
  status: str(r.status) as InviteStatus,
  invitedBy: r.invited_by ? str(r.invited_by) : null,
  createdAt: str(r.created_at),
  expiresAt: str(r.expires_at),
  acceptedAt: r.accepted_at ? str(r.accepted_at) : null,
});

const toPerm = (r: Row): Perm => ({
  canView: !!r.can_view,
  canCreate: !!r.can_create,
  canUpdate: !!r.can_update,
  canDelete: !!r.can_delete,
});

/** Reads the workspace can't do without: a failure must not look like "no institution" or "no periods". */
const must = async <T,>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, fallback: T): Promise<T> => {
  const { data, error } = await p;
  if (error) throw error;
  return data ?? fallback;
};

/** Reads that RLS may refuse (e.g. an editor listing invitations) count as empty, as in the app. */
const soft = async <T,>(p: PromiseLike<{ data: T | null; error: unknown }>, fallback: T): Promise<T> => {
  try {
    const { data, error } = await p;
    return error || data === null ? fallback : data;
  } catch {
    return fallback;
  }
};

/* ---------- Loading from Supabase ---------- */

const reload = async () => {
  const seq = ++loadSeq;
  const user = currentUser;
  const next = await load(user).catch((e) => {
    console.error('Could not load the workspace from Supabase:', e);
    return {
      ...EMPTY,
      session: user ? { userId: user.id } : null,
      accounts: user ? [selfAccount(user, '')] : [],
      loadError: errorText(e, 'Could not load your workspace.'),
    };
  });
  if (seq !== loadSeq) return; // a newer load started meanwhile
  cacheDb = { ...next, recovery: !!user && sessionStorage.getItem(RECOVERY_KEY) === user.id };
  resolveFirstLoad?.();
  resolveFirstLoad = null;
  emit();
};

/** Reloads now and waits for it (used after sign-in and every change, "Try again" and "Re-check"). */
export const refresh = async () => {
  start();
  const { data } = await supabase().auth.getSession();
  currentUser = data.session?.user ?? null;
  await reload();
};

const selfAccount = (user: User, fullName: string): Account => {
  const email = norm(user.email ?? '');
  const meta = (user.user_metadata?.full_name as string | undefined) ?? '';
  return { id: user.id, email, name: fullName.trim() || meta.trim() || nameFromEmail(email), createdAt: user.created_at };
};

const load = async (user: User | null): Promise<DB> => {
  if (!user) return { ...EMPTY };
  const sb = supabase();

  const [profile, myRows, myInvites] = await Promise.all([
    soft(sb.from('profiles').select('full_name').eq('id', user.id).maybeSingle(), null as Row | null),
    must(
      sb
        .from('institution_members')
        .select('id, institution_id, user_id, role, status, joined_at, invited_by, institutions(*)')
        .eq('user_id', user.id)
        .order('joined_at', { ascending: true }),
      [] as Row[],
    ),
    soft(sb.rpc('get_my_pending_invitations'), [] as Row[]),
  ]);

  const me = selfAccount(user, str(profile?.full_name));
  const toMembership = (r: Row): Membership => ({
    id: str(r.id ?? r.membership_id),
    orgId: str(r.institution_id),
    userId: str(r.user_id),
    role: str(r.role) as Role,
    active: str(r.status) === 'active',
    invitedBy: r.invited_by ? str(r.invited_by) : null,
    joinedAt: str(r.joined_at),
  });

  const orgs = myRows.map((r) => r.institutions as Row | null).filter((r): r is Row => !!r).map(toOrg);
  const memberships = myRows.filter((r) => r.institutions).map(toMembership);
  const activeOrgIds = memberships.filter((m) => m.active).map((m) => m.orgId);

  const activeOrg: Record<string, string> = {};
  const savedOrg = pref(PREF_ORG(user.id));
  if (savedOrg) activeOrg[user.id] = savedOrg;
  const chosen = activeOrgIds.includes(savedOrg ?? '') ? savedOrg! : activeOrgIds[0];

  const periods = activeOrgIds.length
    ? (
        await must(
          sb
            .from('reporting_periods')
            .select('id, institution_id, name, start_date, end_date, status')
            .in('institution_id', activeOrgIds)
            .order('start_date', { ascending: false }),
          [] as Row[],
        )
      ).map(toPeriod)
    : [];

  const activePeriod: Record<string, string> = {};
  for (const orgId of activeOrgIds) {
    const p = pref(PREF_PERIOD(user.id, orgId));
    if (p) activePeriod[`${user.id}:${orgId}`] = p;
  }

  const db: DB = {
    ...EMPTY,
    accounts: [me],
    orgs,
    periods,
    memberships,
    myInvites: myInvites.map((r: Row) => ({
      id: str(r.id),
      orgId: str(r.institution_id),
      orgName: str(r.institution_name) || 'Institution',
      role: str(r.role) as InviteRole,
      expiresAt: str(r.expires_at),
      createdAt: str(r.created_at),
    })),
    session: { userId: user.id },
    activeOrg,
    activePeriod,
  };
  if (!chosen) return db;

  // Details of the open institution: my permissions, its members, invitations and custom access.
  const [permRows, memberRows, inviteRows] = await Promise.all([
    soft(sb.rpc('get_my_module_permissions', { p_institution_id: chosen }), [] as Row[]),
    soft(sb.rpc('get_institution_members_details', { p_institution_id: chosen }), [] as Row[]),
    soft(
      sb
        .from('institution_invitations')
        .select('id, institution_id, email, role, status, invited_by, expires_at, accepted_at, created_at')
        .eq('institution_id', chosen)
        .order('created_at', { ascending: false }),
      [] as Row[],
    ),
  ]);

  if (permRows.length) {
    const mine = defaultMatrix(memberships.find((m) => m.orgId === chosen)?.role ?? 'viewer');
    for (const r of permRows) if (r.module) mine[str(r.module)] = toPerm(r);
    db.myPerms[chosen] = mine;
  }

  for (const r of memberRows) {
    const m = toMembership(r);
    if (!db.memberships.some((x) => x.id === m.id)) db.memberships.push(m);
    if (m.userId !== me.id && !db.accounts.some((a) => a.id === m.userId))
      db.accounts.push({ id: m.userId, name: str(r.full_name) || nameFromEmail(str(r.email)), email: norm(str(r.email)), createdAt: '' });
    else if (m.userId === me.id && str(r.full_name)) me.name = str(r.full_name);
  }

  db.invitations = inviteRows.map(toInvite);

  const orgMembershipIds = db.memberships.filter((m) => m.orgId === chosen).map((m) => m.id);
  if (orgMembershipIds.length) {
    const rows = await soft(
      sb
        .from('institution_member_permissions')
        .select('membership_id, module, can_view, can_create, can_update, can_delete')
        .in('membership_id', orgMembershipIds),
      [] as Row[],
    );
    for (const r of rows) {
      const id = str(r.membership_id);
      const m = db.memberships.find((x) => x.id === id);
      if (!m) continue;
      db.overrides[id] ??= defaultMatrix(m.role);
      db.overrides[id][str(r.module)] = toPerm(r);
    }
  }
  return db;
};

/* ---------- Helpers ---------- */

export class WorkspaceError extends Error {}
const fail = (msg: string): never => {
  throw new WorkspaceError(msg);
};

const norm = (email: string) => email.trim().toLowerCase();

const nameFromEmail = (email: string) => {
  const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
  return local ? local.replace(/\b\w/g, (c) => c.toUpperCase()) : 'User';
};

/** Message shown to the user for a Supabase / Postgres error. Errors raised by the app's functions are shown as they are. */
export const errorText = (error: unknown, fallback: string): string => {
  const { message: msg = '', code } = (error ?? {}) as { message?: string; code?: string };
  if (/row-level security|permission denied/i.test(msg) || code === '42501') return 'You do not have permission to do this.';
  if (/overlap/i.test(msg)) return 'Reporting period dates overlap an existing period.';
  if (/failed to fetch|network/i.test(msg)) return 'Network error. Please check your internet connection.';
  return msg || fallback;
};

const dbFail = (error: unknown, fallback: string): never => fail(errorText(error, fallback));

/** Current snapshot, waiting for the first load if the page has only just opened. */
const ready = async (): Promise<DB> => {
  start();
  if (!cacheDb && firstLoad) await firstLoad;
  return cacheDb ?? { ...EMPTY };
};

const sessionUser = (db: DB) => {
  const id = db.session?.userId;
  return (id && db.accounts.find((a) => a.id === id)) || fail('Please sign in to continue.');
};

const activeMembership = (db: DB, userId: string, orgId: string) =>
  db.memberships.find((m) => m.orgId === orgId && m.userId === userId && m.active);

export const effectiveStatus = (inv: Pick<Invitation, 'status' | 'expiresAt'>): InviteStatus =>
  inv.status === 'pending' && Date.parse(inv.expiresAt) <= Date.now() ? 'expired' : inv.status;

/**
 * Where to send a signed-in user, as in the Flutter main shell: anyone with an active membership
 * opens their workspace (whatever their role), and someone with no institution yet goes to onboarding.
 * If loading failed, the workspace page explains it; the setup form must not appear by mistake.
 */
export const homePath = (db: DB | null) => {
  const id = db?.session?.userId;
  if (!db || !id) return '/signup';
  return db.loadError || db.memberships.some((m) => m.userId === id && m.active) ? '/workspace' : '/onboarding';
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

/** `homePath` against the latest loaded state (use right after signing in or up). */
export const homePathNow = () => homePath(cacheDb);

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
    // Same rule as the app (_activateMembership): last used, then an active period, then the newest.
    const picked =
      periods.find((p) => p.id === db.activePeriod[`${user.id}:${chosen.orgId}`]) ??
      periods.find((p) => p.status === 'active') ??
      periods[0] ??
      null;
    active = { membership: chosen, org: chosen.org, period: picked, periods };
  }
  return { user, memberships, active, lostAccess };
};

/** Effective module access: the database's answer for yourself, otherwise custom access or role defaults. */
export const permissionsFor = (db: DB, m: Membership): Matrix =>
  (m.userId === db.session?.userId ? db.myPerms[m.orgId] : undefined) ?? db.overrides[m.id] ?? defaultMatrix(m.role);

/** Invitations for the signed-in account; `email` is kept for older callers (the database already filters by it). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const pendingInvitesFor = (db: DB, _email?: string) =>
  db.myInvites.filter((i) => effectiveStatus({ status: 'pending', expiresAt: i.expiresAt }) === 'pending');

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

/* ---------- Auth (auth_repository.dart) ---------- */

const authMessage = (msg: string) => {
  if (/invalid login credentials/i.test(msg)) return 'Invalid email or password. Please check your credentials.';
  if (/email not confirmed/i.test(msg)) return 'Please confirm your email address first. Check your inbox for the confirmation link.';
  if (/already registered|already exists/i.test(msg)) return 'An account with this email already exists. Please sign in.';
  if (/rate limit|too many/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.';
  if (/failed to fetch|network/i.test(msg)) return 'Network error. Please check your internet connection.';
  return msg || 'Authentication failed. Please try again.';
};

const confirmUrl = () => `${window.location.origin}/confirm-email`;

/** Sends the sign-up confirmation link again. */
export const resendConfirmation = async (email: string) => {
  check(validateEmail(email));
  const { error } = await supabase().auth.resend({ type: 'signup', email: norm(email), options: { emailRedirectTo: confirmUrl() } });
  if (error) fail(authMessage(error.message));
};

/** Creates the account. Returns whether Supabase wants the email confirmed before the first sign-in. */
export const signUp = async (name: string, email: string, password: string) => {
  check(validateFullName(name), validateEmail(email), validatePassword(password));
  const { data, error } = await supabase().auth.signUp({
    email: norm(email),
    password,
    options: { data: { full_name: name.trim() }, emailRedirectTo: confirmUrl() },
  });
  if (error) fail(authMessage(error.message));
  // Supabase hides existing emails behind a fake user with no identities.
  if (data.user && data.user.identities?.length === 0) fail(authMessage('already registered'));
  await refresh();
  return { needsConfirmation: !data.session };
};

export const signIn = async (email: string, password: string) => {
  check(validateEmail(email), validatePassword(password));
  const { error } = await supabase().auth.signInWithPassword({ email: norm(email), password });
  if (error) fail(authMessage(error.message));
  await refresh();
};

export const signOut = async () => {
  await supabase().auth.signOut();
  await refresh();
};

/* ---------- Password recovery (link in the email -> /reset-password) ---------- */

/** Emails a password-reset link. Succeeds even if no account uses this email (Supabase doesn't tell). */
export const requestPasswordReset = async (email: string) => {
  check(validateEmail(email));
  const { error } = await supabase().auth.resetPasswordForEmail(norm(email), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) fail(authMessage(error.message));
};

/** Sets the new password for the user signed in by the reset link, then signs this browser out. */
export const updatePassword = async (newPassword: string) => {
  check(validatePassword(newPassword));
  const auth = supabase().auth;
  const { error } = await auth.updateUser({ password: newPassword });
  if (error) {
    if (/session/i.test(error.message)) {
      setRecoveryUser(null); // /reset-password then offers a new link
      await refresh();
      fail('Your password reset link is no longer valid.');
    }
    fail(authMessage(error.message));
  }
  setRecoveryUser(null);
  await auth.signOut({ scope: 'local' });
  await refresh();
};

/* ---------- Institution / period choice (kept in this browser) ---------- */

export const switchOrganization = async (orgId: string) => {
  const db = await ready();
  const u = sessionUser(db);
  if (!activeMembership(db, u.id, orgId)) fail('Selected institution membership is not active.');
  setPref(PREF_ORG(u.id), orgId);
  await refresh();
};

/** Acknowledges the "access no longer active" notice by moving to an institution still available. */
export const dismissLostAccess = async () => {
  const db = await ready();
  const u = sessionUser(db);
  const next = db.memberships.find((m) => m.userId === u.id && m.active);
  setPref(PREF_ORG(u.id), next ? next.orgId : null);
  await refresh();
};

/* ---------- Reporting periods (workspace_switcher_sheet.dart) ---------- */

export const switchPeriod = async (periodId: string) => {
  const db = await ready();
  const u = sessionUser(db);
  const p = db.periods.find((x) => x.id === periodId) ?? fail('Reporting period not found.');
  if (!activeMembership(db, u.id, p.orgId)) fail('Selected institution membership is not active.');
  setPref(PREF_PERIOD(u.id, p.orgId), p.id);
  cacheDb = { ...db, activePeriod: { ...db.activePeriod, [`${u.id}:${p.orgId}`]: p.id } };
  emit();
};

/** Owners and Admins add a reporting period; it becomes the active one. Periods may not overlap. */
export const createPeriod = async (orgId: string, name: string, startDate: string, endDate: string) => {
  const db = await ready();
  const u = sessionUser(db);
  const me = activeMembership(db, u.id, orgId);
  if (!me || (me.role !== 'owner' && me.role !== 'admin')) fail('Only Owners and Admins can create reporting periods.');
  check(validateRequiredName(name, 'Reporting period name'), validatePeriodDates(startDate, endDate));
  const clash = db.periods.find((p) => p.orgId === orgId && p.startDate <= endDate && startDate <= p.endDate);
  if (clash) fail(`This period overlaps "${clash.name}". Reporting periods cannot overlap.`);
  const { data, error } = await supabase()
    .from('reporting_periods')
    .insert({ institution_id: orgId, name: name.trim(), start_date: startDate, end_date: endDate, status: 'active', created_by: u.id })
    .select('id')
    .single();
  if (error) dbFail(error, 'Could not create the reporting period.');
  setPref(PREF_PERIOD(u.id, orgId), str(data!.id));
  await refresh();
};

/* ---------- Organizations ---------- */

export type OrganizationInput = Omit<Organization, 'id' | 'createdBy' | 'createdAt'> & {
  periodName: string;
  periodStart: string;
  periodEnd: string;
};

const institutionColumns = (o: OrganizationPatch) => ({
  name: o.name.trim(),
  institution_type: o.type,
  address: o.address.trim(),
  city: o.city.trim(),
  state: o.state.trim(),
  country: o.country.trim() || 'India',
  pincode: o.pincode.trim(),
  contact_email: o.contactEmail.trim(),
  contact_phone: o.contactPhone.trim(),
  website: o.website.trim() || null,
  campus_area: o.campusArea,
  built_up_area: o.builtUpArea,
  student_count: o.studentCount,
  faculty_count: o.facultyCount,
  total_population: o.totalPopulation,
});

/** Institution + owner membership + initial reporting period in one transaction (create_institution_with_period). */
export const createOrganization = async (input: OrganizationInput) => {
  const db = await ready();
  const u = sessionUser(db);
  checkOrgFields(input);
  check(validateRequiredName(input.periodName, 'Reporting period name'), validatePeriodDates(input.periodStart, input.periodEnd));
  const cols = institutionColumns(input);
  const params = Object.fromEntries(Object.entries(cols).map(([k, v]) => [`p_${k}`, v]));
  const { data, error } = await supabase().rpc('create_institution_with_period', {
    ...params,
    p_period_name: input.periodName.trim(),
    p_period_start_date: input.periodStart,
    p_period_end_date: input.periodEnd,
  });
  if (error) dbFail(error, 'Unable to create the institution. Please try again.');
  const created = data as { institution?: Row; period?: Row } | null;
  const orgId = str(created?.institution?.id);
  if (orgId) {
    saveAssets(orgId, input);
    setPref(PREF_ORG(u.id), orgId);
    if (created?.period?.id) setPref(PREF_PERIOD(u.id, orgId), str(created.period.id));
  }
  await refresh();
};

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
export const updateOrganization = async (orgId: string, patch: OrganizationPatch) => {
  const db = await ready();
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
  const { error } = await supabase()
    .from('institutions')
    .update(institutionColumns({ ...patch, totalPopulation, name: patch.name.trim() || org.name }))
    .eq('id', orgId)
    .select('id')
    .single();
  if (error) dbFail(error, 'Could not save the institution.');
  saveAssets(orgId, patch);
  await refresh();
};

/* ---------- Invitations (member_repository.dart) ---------- */

/** Creates an invitation and returns the raw token. The database keeps only its hash, so it cannot be shown again. */
export const createInvitation = async (orgId: string, email: string, role: InviteRole, days: number) => {
  const db = await ready();
  const u = sessionUser(db);
  const me = activeMembership(db, u.id, orgId);
  if (!me || !inviteRolesFor(me.role).includes(role)) fail(`You do not have permission to invite a ${role}.`);
  const e = norm(email);
  if (!EMAIL_RE.test(e)) fail('Please enter a valid staff email address.');
  const { data, error } = await supabase().rpc('create_staff_invitation', {
    p_institution_id: orgId,
    p_email: e,
    p_role: role,
    p_expires_in_days: Math.min(Math.max(Math.round(days) || 7, 1), 30),
  });
  if (error) dbFail(error, 'Could not create the invitation.');
  await refresh();
  return str((data as { invite_token?: string })?.invite_token);
};

/** Accepts an invitation with its token; the signed-in email must match the invited email. */
export const acceptInvitation = async (token: string) => {
  check(validateInviteToken(token));
  const db = await ready();
  const u = sessionUser(db);
  const { data, error } = await supabase().rpc('accept_institution_invitation', { p_token: token.trim() });
  if (error) dbFail(error, 'Could not accept the invitation.');
  const inst = (data as { institution?: Row })?.institution;
  if (inst?.id) setPref(PREF_ORG(u.id), str(inst.id));
  await refresh();
  return str(inst?.name) || 'the organization';
};

export const revokeInvitation = async (invitationId: string) => {
  const db = await ready();
  const u = sessionUser(db);
  const inv = db.invitations.find((i) => i.id === invitationId) ?? fail('Invitation not found.');
  const me = activeMembership(db, u.id, inv.orgId);
  if (!me || !(me.role === 'owner' || (me.role === 'admin' && inv.role !== 'admin'))) fail('You cannot revoke this invitation.');
  if (effectiveStatus(inv) !== 'pending') fail('Only pending invitations can be revoked.');
  const { error } = await supabase().from('institution_invitations').update({ status: 'revoked' }).eq('id', invitationId);
  if (error) dbFail(error, 'Could not revoke the invitation.');
  await refresh();
};

/* ---------- Members ---------- */

/** Owners manage everyone but themselves; admins manage editors and viewers. */
export const canManage = (actor: Role, actorUserId: string, target: Membership) => {
  if (target.userId === actorUserId) return false;
  if (actor === 'owner') return true;
  return actor === 'admin' && (target.role === 'editor' || target.role === 'viewer');
};

const managedTarget = async (membershipId: string) => {
  const db = await ready();
  const u = sessionUser(db);
  const target = db.memberships.find((m) => m.id === membershipId) ?? fail('Member not found.');
  const me = activeMembership(db, u.id, target.orgId);
  if (!me || !canManage(me.role, u.id, target)) fail('You do not have permission to manage this member.');
  return { me: me!, target };
};

/** Changing a role also clears custom module access (database trigger). */
export const changeRole = async (membershipId: string, role: Role) => {
  const { me, target } = await managedTarget(membershipId);
  if (role === 'owner' || (me.role === 'admin' && role === 'admin')) fail('You cannot assign that role.');
  if (target.role === role) return;
  const { error } = await supabase().from('institution_members').update({ role }).eq('id', membershipId);
  if (error) dbFail(error, 'Could not change the role.');
  await refresh();
};

export const setMemberActive = async (membershipId: string, active: boolean) => {
  await managedTarget(membershipId);
  const { error } = await supabase()
    .from('institution_members')
    .update({ status: active ? 'active' : 'inactive' })
    .eq('id', membershipId);
  if (error) dbFail(error, 'Could not update the member.');
  await refresh();
};

/** Saves custom module access for a member, or (null) goes back to the role defaults. */
export const setPermissions = async (membershipId: string, matrix: Matrix | null) => {
  await managedTarget(membershipId);
  const table = supabase().from('institution_member_permissions');
  const { error } = matrix
    ? await table.upsert(
        MODULES.map((m) => {
          const p = matrix[m.key] ?? { canView: false, canCreate: false, canUpdate: false, canDelete: false };
          return {
            membership_id: membershipId,
            module: m.key,
            can_view: p.canView,
            can_create: p.canCreate,
            can_update: p.canUpdate,
            can_delete: p.canDelete,
          };
        }),
        { onConflict: 'membership_id,module' },
      )
    : await table.delete().eq('membership_id', membershipId);
  if (error) dbFail(error, 'Could not save module access.');
  await refresh();
};

/** Invite links can't be previewed before sign-in: the database only reveals an invitation to its recipient. */
export const previewInvitation = async (token: string) => {
  void token;
  return null;
};
