'use client';

/* Shared UI for the signed-in workspace pages (team, workspace, onboarding, join). */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { getSession, homePath, refresh, signOut, switchOrganization, switchPeriod, useDb, type InviteStatus, type Role, type Session } from '@/lib/workspace';
import './account-nav.css';

/* ---------- Icons ---------- */

export const Icon = ({ d, size = 18 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export const I = {
  users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  userPlus: <><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><line x1="20" y1="8" x2="20" y2="14" /><line x1="23" y1="11" x2="17" y2="11" /></>,
  mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></>,
  more: <><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>,
  sliders: <><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></>,
  badge: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="11" r="2.5" /><path d="M14 10h4M14 14h4M6 16.5c.6-1.4 1.7-2 3-2s2.4.6 3 2" /></>,
  ban: <><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></>,
  check: <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></>,
  eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>,
  lock: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  x: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  reset: <><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></>,
  building: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></>,
  shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></>,
  info: <><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></>,
  calc: <><rect x="4" y="2" width="16" height="20" rx="2" /><line x1="8" y1="6" x2="16" y2="6" /><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01" /></>,
  activity: <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></>,
  plus: <><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  arrow: <><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></>,
};

/* ---------- Small pieces ---------- */

export const RoleBadge = ({ role, muted }: { role: Role; muted?: boolean }) => (
  <span className={`tm-badge tm-role-${muted ? 'muted' : role}`}>{role.toUpperCase()}</span>
);

export const StatusBadge = ({ status }: { status: InviteStatus }) => (
  <span className={`tm-badge tm-status-${status}`}>{status.toUpperCase()}</span>
);

export const EmptyState = ({ icon, title, message, action }: { icon: ReactNode; title: string; message: string; action?: ReactNode }) => (
  <div className="tm-empty">
    <span className="tm-empty-icon"><Icon d={icon} size={26} /></span>
    <h4>{title}</h4>
    <p>{message}</p>
    {action}
  </div>
);

export const fmtDate = (iso: string) =>
  new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

export const Modal = ({ title, subtitle, onClose, children, wide }: { title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="tm-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`tm-modal${wide ? ' tm-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="tm-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <div className="tm-modal-sub">{subtitle}</div>}
          </div>
          <button className="tm-icon-btn" onClick={onClose} aria-label="Close">
            <Icon d={I.x} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

/** Toast state with auto-dismiss. */
export const useToast = () => {
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = useCallback((msg: string, tone: 'success' | 'error' = 'success') => setToast({ msg, tone }), []);
  const view = toast && (
    <div className={`tm-toast tm-toast-${toast.tone}`} role="status">
      <Icon d={toast.tone === 'success' ? I.check : I.info} />
      {toast.msg}
    </div>
  );
  return { notify, toastView: view };
};

/** Page hero used by the workspace pages. */
export const Hero = ({ label, title, children }: { label: string; title: string; children?: ReactNode }) => (
  <section className="tm-hero">
    <div className="container text-center">
      <span className="tm-label">{label}</span>
      <h1 className="tm-title">{title}</h1>
      <div className="tm-title-bar"></div>
      {children && <p className="tm-desc">{children}</p>}
    </div>
  </section>
);

/** Centered full-page message, e.g. for sign-in or loading states. */
export const Gate = ({ icon, title, message, action }: { icon: ReactNode; title: string; message: string; action?: ReactNode }) => (
  <section className="tm-content ws-gate">
    <div className="container">
      <div className="tm-card ws-narrow">
        <EmptyState icon={icon} title={title} message={message} action={action} />
      </div>
    </div>
  </section>
);

/* ---------- Sign-in check for the workspace pages ---------- */

/**
 * Protects a page: signed-out visitors go to /login (and come back after signing in), and users with no
 * institution go to workspace setup. Render `blocked` while it is set: it is empty while loading or
 * redirecting, or explains why the workspace could not be loaded.
 */
export function useGuard({ needOrg = true }: { needOrg?: boolean } = {}) {
  const db = useDb();
  const router = useRouter();
  const pathname = usePathname();
  const session = getSession(db);
  const loadError = session ? db?.loadError : null;
  const redirect = !db || loadError ? null : !session ? `/login?next=${pathname}` : needOrg && !session.active ? '/onboarding' : null;

  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  const blocked: ReactNode = loadError ? (
    <Gate
      icon={I.info}
      title="Could not load your workspace"
      message={loadError}
      action={<button type="button" className="tm-btn tm-btn-primary" onClick={() => void refresh()}><Icon d={I.reset} /> Try again</button>}
    />
  ) : !db || redirect ? (
    <></>
  ) : null;

  return { db, session, blocked };
}

/**
 * Logs out and lands on the homepage. The homepage opens first: signing out while a protected page is
 * still on screen would make its guard send the user to /login instead.
 */
export function useLogout() {
  const router = useRouter();
  return async () => {
    router.push('/');
    for (let i = 0; i < 60 && window.location.pathname !== '/'; i++) await new Promise((r) => setTimeout(r, 50));
    await signOut();
  };
}

/* ---------- Account menu (used in every navbar) ---------- */

/** Who is signed in, where they are working, and what they can switch to. */
function AccountMenu({ session, onClose }: { session: Session; onClose?: () => void }) {
  const leave = useLogout();
  const { user, active, memberships } = session;
  const logout = () => {
    onClose?.();
    void leave();
  };

  return (
    <>
      <div className="c2c-acct-head">
        <strong>{user.name}</strong>
        <span>{user.email}</span>
        {active && (
          <span className="c2c-acct-org">
            {active.org.name} · {active.membership.role.toUpperCase()}
          </span>
        )}
      </div>
      {active ? (
        <>
          <Link href="/profile" onClick={onClose}>My profile</Link>
          <Link href="/profile#campus" onClick={onClose}>Campus details</Link>
          <div className="c2c-acct-switch">
            {memberships.length > 1 && (
              <label>
                <span>Institution</span>
                <select value={active.org.id} onChange={(e) => void switchOrganization(e.target.value).catch(() => {})}>
                  {memberships.map((m) => <option key={m.orgId} value={m.orgId}>{m.org.name}</option>)}
                </select>
              </label>
            )}
            {active.period && (
              <label>
                <span>Reporting period</span>
                <select value={active.period.id} onChange={(e) => void switchPeriod(e.target.value).catch(() => {})}>
                  {active.periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
          </div>
          <Link href="/onboarding?tab=join" onClick={onClose}>Join another institution</Link>
        </>
      ) : (
        <Link href="/onboarding" onClick={onClose}>Set up your workspace</Link>
      )}
      <button type="button" className="c2c-acct-out" onClick={logout}>Logout</button>
    </>
  );
}

export function AccountNav({ mobile, onClose }: { mobile?: boolean; onClose?: () => void }) {
  const session = getSession(useDb());
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!session) {
    return mobile ? (
      <Link href="/login" className="nav-btn-login-mobile" onClick={onClose}>Login / Sign up</Link>
    ) : (
      <Link href="/login" className="btn-login-nav" id="login-nav-trigger">Login / Sign up</Link>
    );
  }

  if (mobile)
    return (
      <div className="c2c-acct-mobile">
        <AccountMenu session={session} onClose={onClose} />
      </div>
    );

  const { user } = session;
  return (
    <div className="c2c-acct" ref={ref}>
      <button type="button" className="c2c-acct-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="c2c-acct-avatar">{user.name[0]?.toUpperCase()}</span>
        <span className="c2c-acct-name">{user.name.split(' ')[0]}</span>
      </button>
      {open && (
        <div className="c2c-acct-menu">
          <AccountMenu session={session} onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

export type NavKey = 'calculator' | 'planner' | 'workspace' | 'team' | 'onboarding' | 'profile' | 'access';

/**
 * Site navigation, by sign-in state:
 *  - signed out:            public sections only (Home, About, Methodology, Features, Privacy)
 *  - signed in, no institute: + Workspace Setup (register form + invitations)
 *  - member of an institute: + Calculator, Planner, Workspace, and Team when their access includes
 *                             viewing Team & Members (all roles by default, as in the Flutter app)
 * `base` is '' on the homepage (in-page anchors) and '/' elsewhere.
 */
export function SiteNavLinks({ current, base = '/', onClick }: { current?: NavKey; base?: '' | '/'; onClick?: () => void }) {
  const db = useDb();
  const session = getSession(db);
  const cls = (key?: NavKey) => `nav-link${key && current === key ? ' active' : ''}`;
  const section = (id: string, label: string) =>
    base ? (
      <Link key={id} href={`/#${id}`} className="nav-link" onClick={onClick}>{label}</Link>
    ) : (
      <a key={id} href={`#${id}`} className={id === 'home' ? 'nav-link active' : 'nav-link'} onClick={onClick}>{label}</a>
    );

  return (
    <>
      {section('home', 'Home')}
      {section('about', 'About')}
      {section('methodology', 'Methodology')}
      {section('features', 'Features')}
      {session &&
        (session.active ? (
          <>
            <Link href="/calculator" className={cls('calculator')} onClick={onClick}>Calculator</Link>
            <Link href="/planner" className={cls('planner')} onClick={onClick}>Planner</Link>
            <Link href="/workspace" className={cls(current === 'team' ? 'team' : 'workspace')} onClick={onClick}>Workspace</Link>
          </>
        ) : (
          <Link href={homePath(db)} className={cls('onboarding')} onClick={onClick}>{db?.loadError ? 'Workspace' : 'Workspace Setup'}</Link>
        ))}
      {!session && section('privacy', 'Privacy')}
    </>
  );
}

/** True once the browser store has loaded and a user is signed in. */
export const useSignedIn = () => !!getSession(useDb());

/* ---------- Navbar for the workspace pages (same markup/classes as the calculator page) ---------- */

/** `solid`: always use the white (scrolled) navbar, for pages whose content starts with a dark banner. */
export function AppNavbar({ current, solid }: { current?: NavKey; solid?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const close = () => setOpen(false);

  return (
    <header className={`navbar${scrolled || solid ? ' scrolled' : ''}`} id="navbar">
      <div className="nav-container">
        <Link href="/#home" className="logo" id="nav-logo">
          <svg className="logo-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 8.5C18.4 18 14.5 20 11 20z"></path>
            <path d="M19 2c-2.26 4.33-5.27 7.14-8 10"></path>
          </svg>
          <span>Code<span>2Carbon</span></span>
        </Link>

        <nav className={`nav-menu${open ? ' active' : ''}`} id="nav-menu">
          <SiteNavLinks current={current} onClick={close} />
          <AccountNav mobile onClose={close} />
        </nav>

        <div className="nav-actions">
          <AccountNav />
          <button className={`hamburger-toggle${open ? ' active' : ''}`} id="hamburger-toggle" aria-label="Toggle Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <span></span>
            <span></span>
            <span></span>
          </button>
        </div>
      </div>
    </header>
  );
}
