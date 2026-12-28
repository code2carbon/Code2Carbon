'use client';

/*
 * Team directory: members and invitations of the active institution, shown as the Team tab of
 * the Workspace page. Owners/Admins add staff by email + one access level; the invitee accepts
 * with the token. Ported from the Flutter TeamManagementScreen, InviteStaffDialog and
 * MemberPermissionsSheet (App/code2carbon-app/lib/features/members/).
 */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ACTIONS,
  MODULES,
  ROLE_INFO,
  EMAIL_RE,
  canManage,
  changeRole,
  createInvitation,
  defaultMatrix,
  getSession,
  inviteRolesFor,
  orgInvitations,
  orgMembers,
  permissionsFor,
  revokeInvitation,
  setMemberActive,
  setPermissions,
  useDb,
  type Action,
  type InviteRole,
  type Matrix,
  type Role,
} from '@/lib/workspace';
import { EmptyState, I, Icon, Modal, RoleBadge, StatusBadge, fmtDate } from '@/components/workspace-ui';

type Member = ReturnType<typeof orgMembers>[number];
type Invite = ReturnType<typeof orgInvitations>[number];

type Dialog =
  | { kind: 'invite' }
  | { kind: 'role'; member: Member }
  | { kind: 'perms'; member: Member; readOnly: boolean }
  | { kind: 'confirm'; title: string; message: string; confirmLabel: string; destructive: boolean; onConfirm: () => void }
  | null;

/* ---------- Row action menu ---------- */

const ActionMenu = ({ items }: { items: { label: string; icon: ReactNode; onClick: () => void; danger?: boolean; positive?: boolean }[] }) => {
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

  return (
    <div className="tm-menu" ref={ref}>
      <button className="tm-icon-btn" aria-label="Member actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon d={I.more} />
      </button>
      {open && (
        <div className="tm-menu-list" role="menu">
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              className={`tm-menu-item${it.danger ? ' danger' : ''}${it.positive ? ' positive' : ''}`}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
            >
              <Icon d={it.icon} size={16} />
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- Team directory ---------- */

export type TeamTab = 'members' | 'invitations';

export default function TeamPanel({
  tab,
  onTab,
  inviteNonce,
  notify,
}: {
  tab: TeamTab;
  onTab: (t: TeamTab) => void;
  /** Increment to open the Add Staff dialog (e.g. from ?invite=1 or a quick action). */
  inviteNonce: number;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const db = useDb();
  const session = getSession(db);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const setTab = onTab;

  useEffect(() => {
    if (inviteNonce) setDialog({ kind: 'invite' }); // eslint-disable-line react-hooks/set-state-in-effect
  }, [inviteNonce]);

  if (!db || !session?.active) return null;
  const { user, active } = session;
  const { org, membership: me } = active;
  const actorRole = me.role;
  const canInvite = inviteRolesFor(actorRole).length > 0;
  const members = orgMembers(db, org.id).sort((a, b) => ['owner', 'admin', 'editor', 'viewer'].indexOf(a.role) - ['owner', 'admin', 'editor', 'viewer'].indexOf(b.role));
  const invites = orgInvitations(db, org.id);

  const closeDialog = () => setDialog(null);
  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      notify(ok);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Something went wrong.', 'error');
    }
  };

  const canRevoke = (inv: Invite) => inv.status === 'pending' && (actorRole === 'owner' || (actorRole === 'admin' && inv.role !== 'admin'));

  const q = query.trim().toLowerCase();
  const visibleMembers = members.filter((m) => !q || m.name.toLowerCase().includes(q) || m.email.includes(q) || m.role.includes(q));
  const visibleInvites = invites.filter((i) => !q || i.email.includes(q) || i.role.includes(q) || i.status.includes(q));
  const activeCount = members.filter((m) => m.active).length;
  const pendingCount = invites.filter((i) => i.status === 'pending').length;

  const toggleStatus = (m: Member) => {
    const deactivating = m.active;
    setDialog({
      kind: 'confirm',
      title: deactivating ? 'Deactivate Member?' : 'Reactivate Member?',
      message: deactivating
        ? `${m.name} will immediately lose access to ${org.name}. Records they created are kept.`
        : `${m.name} will regain ${m.role.toUpperCase()} access to ${org.name}.`,
      confirmLabel: deactivating ? 'Deactivate' : 'Reactivate',
      destructive: deactivating,
      onConfirm: () => run(() => setMemberActive(m.id, !deactivating), deactivating ? `${m.name} has been deactivated.` : `${m.name} has been reactivated.`),
    });
  };

  const revoke = (inv: Invite) =>
    setDialog({
      kind: 'confirm',
      title: 'Revoke Invitation?',
      message: `The invite link sent to ${inv.email} will stop working.`,
      confirmLabel: 'Revoke',
      destructive: true,
      onConfirm: () => run(() => revokeInvitation(inv.id), 'Invitation revoked.'),
    });

  const memberActions = (m: Member) => [
    ...(m.role !== 'owner'
      ? [
          { label: 'Change Access Level', icon: I.badge, onClick: () => setDialog({ kind: 'role', member: m }) },
          { label: 'Fine-tune Module Access', icon: I.sliders, onClick: () => setDialog({ kind: 'perms', member: m, readOnly: false }) },
        ]
      : []),
    m.active
      ? { label: 'Deactivate Member', icon: I.ban, onClick: () => toggleStatus(m), danger: true }
      : { label: 'Reactivate Member', icon: I.check, onClick: () => toggleStatus(m), positive: true },
  ];

  return (
    <>
    <div className="tm-card">
      <div className="tm-card-head">
        <span className="tm-head-icon"><Icon d={I.users} size={24} /></span>
        <div className="tm-head-titles">
          <h3>Team Directory</h3>
          <p>{activeCount} active {activeCount === 1 ? 'member' : 'members'}{canInvite && pendingCount ? ` · ${pendingCount} pending ${pendingCount === 1 ? 'invite' : 'invites'}` : ''}</p>
        </div>
        {canInvite && (
          <button className="tm-btn tm-btn-primary" onClick={() => setDialog({ kind: 'invite' })}>
            <Icon d={I.userPlus} /> Add Staff
          </button>
        )}
      </div>

      <div className="tm-toolbar">
        <div className="tm-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'members'} className={tab === 'members' ? 'active' : ''} onClick={() => setTab('members')}>
            Members <span className="tm-tab-count">{members.length}</span>
          </button>
          {canInvite && (
            <button role="tab" aria-selected={tab === 'invitations'} className={tab === 'invitations' ? 'active' : ''} onClick={() => setTab('invitations')}>
              Invitations <span className="tm-tab-count">{pendingCount}</span>
            </button>
          )}
        </div>
        <input
          className="tm-search"
          type="search"
          placeholder={tab === 'members' ? 'Search name, email or role' : 'Search email, role or status'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search"
        />
      </div>

      {tab === 'members' || !canInvite ? (
        visibleMembers.length === 0 ? (
          <EmptyState icon={I.users} title="No members found" message="No members match your search." />
        ) : (
          <ul className="tm-list">
            {visibleMembers.map((m) => {
              const isMe = m.userId === user.id;
              return (
                <li key={m.id} className={`tm-row${m.active ? '' : ' inactive'}`}>
                  <span className="tm-avatar">{m.name[0]?.toUpperCase()}</span>
                  <div className="tm-row-main">
                    <div className="tm-row-title">
                      <strong>{isMe ? `${m.name} (You)` : m.name}</strong>
                      <RoleBadge role={m.role} muted={!m.active} />
                      {db.overrides[m.id] && <span className="tm-badge tm-badge-custom">CUSTOM ACCESS</span>}
                      {!m.active && <span className="tm-badge tm-status-revoked">INACTIVE</span>}
                    </div>
                    <span className="tm-row-sub">{m.email}</span>
                  </div>
                  <span className="tm-row-date">Joined {fmtDate(m.joinedAt)}</span>
                  <div className="tm-row-actions">
                    {canManage(actorRole, user.id, m) ? (
                      <ActionMenu items={memberActions(m)} />
                    ) : isMe && m.role !== 'owner' ? (
                      <button className="tm-icon-btn" aria-label="View my access" title="View my access" onClick={() => setDialog({ kind: 'perms', member: m, readOnly: true })}>
                        <Icon d={I.eye} />
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : visibleInvites.length === 0 ? (
        <EmptyState
          icon={I.mail}
          title={invites.length ? 'No matching invitations' : 'No invitations yet'}
          message="Add a staff member by email to send them an invite link."
          action={
            <button className="tm-btn tm-btn-primary" onClick={() => setDialog({ kind: 'invite' })}>
              Add Staff
            </button>
          }
        />
      ) : (
        <ul className="tm-list">
          {visibleInvites.map((inv) => (
            <li key={inv.id} className="tm-row">
              <span className="tm-avatar tm-avatar-mail"><Icon d={I.mail} size={18} /></span>
              <div className="tm-row-main">
                <strong>{inv.email}</strong>
                <div className="tm-row-title">
                  <RoleBadge role={inv.role} />
                  <StatusBadge status={inv.status} />
                  <span className="tm-row-meta">
                    {inv.status === 'accepted' && inv.acceptedAt
                      ? `Accepted ${fmtDate(inv.acceptedAt)}`
                      : `${inv.status === 'pending' ? 'Expires' : 'Expired'} ${fmtDate(inv.expiresAt)}`}
                  </span>
                </div>
              </div>
              <div className="tm-row-actions">
                {canRevoke(inv) && (
                  <button className="tm-btn tm-btn-text-danger" onClick={() => revoke(inv)}>
                    Revoke
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
      {dialog?.kind === 'invite' && canInvite && (
        <InviteDialog
          orgId={org.id}
          orgName={org.name}
          actorRole={actorRole}
          onClose={closeDialog}
          onCreated={() => setTab('invitations')}
          notify={notify}
        />
      )}

      {dialog?.kind === 'role' && (
        <Modal title="Change Access Level" subtitle={dialog.member.name} onClose={closeDialog}>
          <div className="tm-role-choices">
            {inviteRolesFor(actorRole).map((r) => (
              <button
                key={r}
                className={`tm-choice${dialog.member.role === r ? ' selected' : ''}`}
                onClick={() => {
                  if (r !== dialog.member.role) run(() => changeRole(dialog.member.id, r), `${dialog.member.name} is now ${ROLE_INFO[r].title}.`);
                  closeDialog();
                }}
              >
                <span className="tm-choice-text">
                  <strong>
                    {ROLE_INFO[r].title}
                    {dialog.member.role === r && <span className="tm-badge tm-role-owner">CURRENT</span>}
                  </strong>
                  <span>{ROLE_INFO[r].desc}</span>
                </span>
                <span className="tm-radio" aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="tm-note">Changing the access level resets any fine-tuned module access to the new level&apos;s defaults.</p>
          <div className="tm-modal-foot">
            <button className="tm-btn tm-btn-outline tm-btn-block" onClick={closeDialog}>Cancel</button>
          </div>
        </Modal>
      )}

      {dialog?.kind === 'perms' && (
        <PermissionsDialog
          member={dialog.member}
          readOnly={dialog.readOnly}
          actorIsOwner={actorRole === 'owner'}
          initial={permissionsFor(db, dialog.member)}
          hasOverride={!!db.overrides[dialog.member.id]}
          onClose={closeDialog}
          onSave={(matrix) => {
            run(() => setPermissions(dialog.member.id, matrix), 'Module access saved.');
            closeDialog();
          }}
          onReset={() => {
            run(() => setPermissions(dialog.member.id, null), 'Module access reset to defaults.');
            closeDialog();
          }}
        />
      )}

      {dialog?.kind === 'confirm' && (
        <Modal title={dialog.title} onClose={closeDialog}>
          <p className="tm-confirm-msg">{dialog.message}</p>
          <div className="tm-modal-foot">
            <button className="tm-btn tm-btn-outline" onClick={closeDialog}>Cancel</button>
            <button
              className={`tm-btn ${dialog.destructive ? 'tm-btn-danger' : 'tm-btn-primary'}`}
              onClick={() => {
                dialog.onConfirm();
                closeDialog();
              }}
            >
              {dialog.confirmLabel}
            </button>
          </div>
        </Modal>
      )}

    </>
  );
}

/* ---------- Add staff: email + one access level ---------- */

function InviteDialog({
  orgId,
  orgName,
  actorRole,
  onClose,
  onCreated,
}: {
  orgId: string;
  orgName: string;
  actorRole: Role;
  onClose: () => void;
  onCreated: () => void;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const allowed = inviteRolesFor(actorRole);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InviteRole>(allowed.includes('editor') ? 'editor' : allowed[0]);
  const [days, setDays] = useState(7);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ email: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) return setError('Please enter a valid email address.');
    setBusy(true);
    try {
      await createInvitation(orgId, addr, role, days);
      setCreated({ email: addr.toLowerCase() });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the invitation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add Staff" subtitle={`Invite someone to ${orgName}`} onClose={onClose}>
      {created ? (
        <div className="tm-token-card">
          <div className="tm-token-head">
            <Icon d={I.check} /> Invitation sent to {created.email}
          </div>
          <p>
            We&apos;ve emailed them an invitation to join {orgName} as <strong>{ROLE_INFO[role].title}</strong>. They create an
            account with this email, sign in and accept the invitation. No institute form needed.
          </p>
          <div className="tm-modal-foot">
            <button
              className="tm-btn tm-btn-outline"
              onClick={() => {
                setCreated(null);
                setEmail('');
              }}
            >
              <Icon d={I.mail} /> Invite Another
            </button>
            <button className="tm-btn tm-btn-primary" onClick={onClose}>
              <Icon d={I.check} /> Done
            </button>
          </div>
        </div>
      ) : (
        <form className="tm-form" onSubmit={submit} noValidate>
          {error && (
            <div className="tm-alert" role="alert">
              <Icon d={I.info} /> {error}
            </div>
          )}
          <label className="tm-field">
            <span>Email Address <em>*</em></span>
            <input
              type="email"
              placeholder="staff@organization.edu"
              value={email}
              autoFocus
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
            />
          </label>

          <div className="tm-field" role="radiogroup" aria-label="Access level">
            <span>Access Level</span>
            <div className="ws-levels">
              {allowed.map((r) => (
                <button type="button" role="radio" aria-checked={role === r} key={r} className={`tm-choice${role === r ? ' selected' : ''}`} onClick={() => setRole(r)}>
                  <span className="tm-choice-text">
                    <strong>{ROLE_INFO[r].title}</strong>
                    <span>{ROLE_INFO[r].desc}</span>
                  </span>
                  <span className="tm-radio" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <label className="tm-field">
            <span>Invitation Expires In</span>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {[1, 3, 7, 14, 30].map((d) => (
                <option key={d} value={d}>{d} {d === 1 ? 'day' : 'days'}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="tm-btn tm-btn-primary tm-btn-block" disabled={busy}>
            <Icon d={I.mail} /> Send Invitation
          </button>
        </form>
      )}
    </Modal>
  );
}

/* ---------- Fine-tune module access (MemberPermissionsSheet) ---------- */

function PermissionsDialog({
  member,
  readOnly,
  actorIsOwner,
  initial,
  hasOverride,
  onClose,
  onSave,
  onReset,
}: {
  member: Member;
  readOnly: boolean;
  actorIsOwner: boolean;
  initial: Matrix;
  hasOverride: boolean;
  onClose: () => void;
  onSave: (m: Matrix) => void;
  onReset: () => void;
}) {
  const [matrix, setMatrix] = useState<Matrix>(initial);
  const canEditAny = !readOnly && member.role !== 'owner';
  const isViewer = member.role === 'viewer';

  const update = (mod: string, action: Action, value: boolean) =>
    setMatrix((m) => {
      const p = { ...m[mod], [action]: value };
      if (action === 'canView' && !value) Object.assign(p, { canCreate: false, canUpdate: false, canDelete: false });
      if (action !== 'canView' && value) p.canView = true;
      return { ...m, [mod]: p };
    });

  return (
    <Modal
      wide
      title={readOnly ? 'Your Module Access' : 'Fine-tune Module Access'}
      subtitle={
        <>
          {member.name} <RoleBadge role={member.role} />
        </>
      }
      onClose={onClose}
    >
      {readOnly && (
        <div className="tm-info">
          <Icon d={I.lock} /> Read-only view of what you can do in each module.
        </div>
      )}
      {canEditAny && isViewer && (
        <div className="tm-info">
          <Icon d={I.info} /> Viewers are read-only. Change the access level to Editor to allow changes.
        </div>
      )}
      {canEditAny && (
        <div className="tm-perm-tools">
          <button className="tm-btn tm-btn-text" onClick={onReset} disabled={!hasOverride}>
            <Icon d={I.reset} size={16} /> Reset to {ROLE_INFO[member.role].title} defaults
          </button>
        </div>
      )}

      <div className="tm-perm-list">
        {MODULES.map((mod) => {
          const p = matrix[mod.key] ?? defaultMatrix(member.role)[mod.key];
          const restricted = mod.key === 'members' && !actorIsOwner;
          const rowEditable = canEditAny && !restricted;
          return (
            <div key={mod.key} className="tm-perm-row">
              <div className="tm-perm-name">
                <strong>{mod.label}</strong>
                <span>{mod.group}</span>
                {restricted && !readOnly && <span className="tm-badge tm-status-pending">OWNER ONLY</span>}
              </div>
              <div className="tm-chips">
                {ACTIONS.map((a) => {
                  const disabled = !rowEditable || (isViewer && a.key !== 'canView');
                  return (
                    <label key={a.key} className={`tm-chip${p[a.key] ? ' on' : ''}${disabled ? ' disabled' : ''}`}>
                      <input type="checkbox" checked={p[a.key]} disabled={disabled} onChange={(e) => update(mod.key, a.key, e.target.checked)} />
                      {a.label}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {canEditAny && (
        <div className="tm-modal-foot">
          <button className="tm-btn tm-btn-outline" onClick={onClose}>Cancel</button>
          <button className="tm-btn tm-btn-primary" onClick={() => onSave(matrix)}>Save Module Access</button>
        </div>
      )}
    </Modal>
  );
}
