/* ==========================================================================
   CarbonTrack / Code2Carbon — Navbar profile button + dropdown
   ==========================================================================
   Needs, loaded BEFORE this file: supabase-js, supabase-client.js, auth.js.

   Signed in  -> ONE button at the top right: round avatar (initials) + first
                 name. auth.js hides the "Login" links at the same time.
   Click      -> dropdown with:
                   • header: full name, email, campus, role
                   • My profile: edit full name + phone   (public.profiles)
                   • Campus details: edit (owner/admin) or read-only
                                                         (public.institutions)
                   • Set up / join campus (only when the user has no campus)
                   • Logout
   Closes on a click outside, on Escape, or when the button is clicked again.

   Who may edit the campus: the app only allows owner/admin
   (InstitutionMembership.isAdminOrOwner) and the database policy
   "Owners and admins can update institution" enforces the same rule.
   There is no per-module "can_update" permission for campus details
   (institution_member_permissions only covers data modules), so everyone
   else sees the details read-only.
   ========================================================================== */

(function () {
    'use strict';

    const sb = window.ctSupabase || null;
    const A = window.CTAuth;
    if (!A || !sb) return;

    const PHONE_RE = /^[0-9+()\-\s]{6,20}$/;
    const typeLabel = (v) => {
        const found = (A.institutionTypes || []).find(([value]) => value === v);
        return found ? found[1] : (v || '—');
    };

    let root = null;
    let btn = null;
    let menu = null;
    let state = A.getState();
    const dirty = { profile: false, campus: false };

    /* ------------------------------------------------------------------
       Helpers
       ------------------------------------------------------------------ */

    const $ = (id) => document.getElementById(id);

    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([k, v]) => {
            if (v === null || v === undefined || v === false) return;
            if (k === 'text') node.textContent = v;
            else if (k === 'class') node.className = v;
            else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
            else node.setAttribute(k, v === true ? '' : v);
        });
        (children || []).forEach(c => node.append(c));
        return node;
    }

    function initials(name, email) {
        const words = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase();
        if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
        return String(email || '?').charAt(0).toUpperCase();
    }

    function firstName(name, email) {
        const first = String(name || '').trim().split(/\s+/)[0];
        return first || String(email || '').split('@')[0] || 'Profile';
    }

    function canEditCampus(s) {
        return s.role === 'owner' || s.role === 'admin';
    }

    function show(text, ok, target) {
        target.textContent = text;
        target.className = 'ct-pm-msg ' + (ok ? 'ct-pm-msg-ok' : 'ct-pm-msg-error');
        target.hidden = false;
        if (ok) setTimeout(() => { if (target.textContent === text) target.hidden = true; }, 3500);
    }

    function setBusy(button, busy) {
        button.disabled = busy;
        button.textContent = busy ? 'Saving…' : 'Save';
    }

    function field(id, label, input) {
        return el('div', { class: 'form-control ct-field' }, [el('label', { for: id, text: label }), input]);
    }

    /* ------------------------------------------------------------------
       Build the button + dropdown once
       ------------------------------------------------------------------ */

    function build() {
        const actions = document.querySelector('.nav-actions');
        if (!actions) return false;     // page without a navbar (e.g. reset-password.html)

        btn = el('button', {
            type: 'button', class: 'ct-profile-btn', id: 'ct-profile-btn',
            'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': 'ct-profile-menu'
        }, [
            el('span', { class: 'ct-avatar', id: 'ct-profile-initials', 'aria-hidden': 'true' }),
            el('span', { class: 'ct-profile-first', id: 'ct-profile-first' }),
            el('span', { class: 'ct-profile-caret', 'aria-hidden': 'true', text: '▾' })
        ]);
        btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });

        // --- My profile panel ---
        const profileForm = el('form', { class: 'ct-pm-form', id: 'ct-pm-profile-form', novalidate: true }, [
            field('ct-pm-name', 'Full Name', el('input', { id: 'ct-pm-name', type: 'text', autocomplete: 'name' })),
            field('ct-pm-phone', 'Phone (optional)', el('input', { id: 'ct-pm-phone', type: 'tel', autocomplete: 'tel', placeholder: '+91 98765 43210' })),
            el('div', { class: 'ct-pm-form-row' }, [
                el('span', { class: 'ct-pm-msg', id: 'ct-pm-profile-msg', role: 'status', hidden: true }),
                el('button', { type: 'submit', class: 'btn btn-primary ct-pm-save', id: 'ct-pm-profile-save', text: 'Save' })
            ])
        ]);
        profileForm.addEventListener('input', () => { dirty.profile = true; });
        profileForm.addEventListener('submit', saveProfile);

        // --- Campus details panel (form for owner/admin, list for others) ---
        const typeSelect = el('select', { id: 'ct-pm-inst-type' },
            (A.institutionTypes || []).map(([v, l]) => el('option', { value: v, text: l })));
        const num = (id, step) => el('input', { id, type: 'number', min: '0', step });
        const campusForm = el('form', { class: 'ct-pm-form', id: 'ct-pm-campus-form', novalidate: true }, [
            field('ct-pm-inst-name', 'Institution Name *', el('input', { id: 'ct-pm-inst-name', type: 'text' })),
            field('ct-pm-inst-type', 'Institution Type', typeSelect),
            field('ct-pm-inst-address', 'Address', el('input', { id: 'ct-pm-inst-address', type: 'text' })),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-pm-inst-city', 'City', el('input', { id: 'ct-pm-inst-city', type: 'text' })),
                field('ct-pm-inst-state', 'State', el('input', { id: 'ct-pm-inst-state', type: 'text' }))
            ]),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-pm-inst-campus-area', 'Campus Area (Acres)', num('ct-pm-inst-campus-area', 'any')),
                field('ct-pm-inst-builtup', 'Built-up Area (m²)', num('ct-pm-inst-builtup', 'any'))
            ]),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-pm-inst-students', 'Students', num('ct-pm-inst-students', '1')),
                field('ct-pm-inst-faculty', 'Faculty & Staff', num('ct-pm-inst-faculty', '1'))
            ]),
            field('ct-pm-inst-population', 'Total Population', num('ct-pm-inst-population', '1')),
            el('div', { class: 'ct-pm-form-row' }, [
                el('span', { class: 'ct-pm-msg', id: 'ct-pm-campus-msg', role: 'status', hidden: true }),
                el('button', { type: 'submit', class: 'btn btn-primary ct-pm-save', id: 'ct-pm-campus-save', text: 'Save' })
            ])
        ]);
        campusForm.addEventListener('input', () => { dirty.campus = true; });
        campusForm.addEventListener('submit', saveCampus);

        const campusReadOnly = el('div', { id: 'ct-pm-campus-readonly' }, [
            el('dl', { class: 'ct-pm-dl', id: 'ct-pm-campus-dl' }),
            el('p', { class: 'ct-pm-note', text: 'Only the campus owner or an admin can edit these details.' })
        ]);

        const section = (key, label, body) => {
            const head = el('button', {
                type: 'button', class: 'ct-pm-item', id: `ct-pm-${key}-toggle`,
                'aria-expanded': 'false', 'aria-controls': `ct-pm-${key}-panel`
            }, [el('span', { text: label }), el('span', { class: 'ct-pm-chev', 'aria-hidden': 'true', text: '›' })]);
            const panel = el('div', { class: 'ct-pm-panel', id: `ct-pm-${key}-panel`, hidden: true }, body);
            head.addEventListener('click', () => togglePanel(key));
            return el('div', { class: 'ct-pm-section', id: `ct-pm-${key}-section` }, [head, panel]);
        };

        menu = el('div', { class: 'ct-profile-menu', id: 'ct-profile-menu', role: 'region', 'aria-label': 'Your profile', hidden: true }, [
            el('div', { class: 'ct-pm-header' }, [
                el('span', { class: 'ct-avatar ct-avatar-lg', id: 'ct-pm-initials', 'aria-hidden': 'true' }),
                el('div', { class: 'ct-pm-who' }, [
                    el('strong', { id: 'ct-pm-fullname' }),
                    el('span', { class: 'ct-pm-email', id: 'ct-pm-email' }),
                    el('span', { class: 'ct-pm-campus', id: 'ct-pm-campus' })
                ])
            ]),
            section('profile', 'My profile', [profileForm]),
            section('campus', 'Campus details', [campusForm, campusReadOnly]),
            el('button', { type: 'button', class: 'ct-pm-item ct-pm-setup', id: 'ct-pm-setup',
                onclick: () => { close(); A.openCampusSetup(); } }, [el('span', { text: 'Set up / join campus' })]),
            el('button', { type: 'button', class: 'ct-pm-item ct-pm-logout', id: 'ct-pm-logout',
                onclick: () => { close(); A.logout(); } }, [el('span', { text: 'Logout' })])
        ]);
        menu.addEventListener('click', (e) => e.stopPropagation());

        root = el('div', { class: 'ct-profile', id: 'ct-profile', hidden: true }, [btn, menu]);
        const loginBtn = $('login-nav-trigger');
        actions.insertBefore(root, loginBtn || actions.firstChild);

        document.addEventListener('click', (e) => { if (isOpen() && !root.contains(e.target)) close(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { close(); btn.focus(); } });
        return true;
    }

    /* ------------------------------------------------------------------
       Open / close
       ------------------------------------------------------------------ */

    const isOpen = () => !!menu && !menu.hidden;

    function toggle() { isOpen() ? close() : openMenu(); }

    function openMenu() {
        fill(true);
        menu.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        // Close the mobile hamburger menu if it is open, so they don't overlap.
        const navMenu = $('nav-menu');
        const burger = $('hamburger-toggle');
        if (navMenu) navMenu.classList.remove('active');
        if (burger) burger.classList.remove('active');
    }

    function close() {
        if (!menu) return;
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
    }

    function togglePanel(key) {
        ['profile', 'campus'].forEach(k => {
            const panel = $(`ct-pm-${k}-panel`);
            const head = $(`ct-pm-${k}-toggle`);
            const openIt = k === key && panel.hidden;
            panel.hidden = !openIt;
            head.setAttribute('aria-expanded', String(openIt));
            head.classList.toggle('ct-pm-item-open', openIt);
        });
    }

    /* ------------------------------------------------------------------
       Fill the button and dropdown from CTAuth state
       ------------------------------------------------------------------ */

    function fill(force) {
        const s = state;
        const name = s.displayName || '';
        $('ct-profile-initials').textContent = initials(name, s.email);
        $('ct-profile-first').textContent = firstName(name, s.email);
        btn.title = `${name || s.email} — open profile menu`;

        $('ct-pm-initials').textContent = initials(name, s.email);
        $('ct-pm-fullname').textContent = name || 'Your account';
        $('ct-pm-email').textContent = s.email || '';
        $('ct-pm-campus').textContent = s.loading ? 'Loading your campus…'
            : s.hasCampus ? `${s.activeInstitution.name} · ${s.role}`
            : (s.membershipError || 'No campus linked yet');

        $('ct-pm-setup').hidden = s.hasCampus || s.loading || !!s.membershipError;
        $('ct-pm-campus-section').hidden = !s.hasCampus;

        // Profile form (don't overwrite what the user is typing)
        if (force || !dirty.profile) {
            $('ct-pm-name').value = (s.profile && s.profile.full_name) || name;
            $('ct-pm-phone').value = (s.profile && s.profile.phone) || '';
            dirty.profile = false;
        }

        // Campus: editable form or read-only list
        if (s.hasCampus) {
            const inst = s.activeInstitution;
            const editable = canEditCampus(s);
            $('ct-pm-campus-form').hidden = !editable;
            $('ct-pm-campus-readonly').hidden = editable;
            if (editable && (force || !dirty.campus)) {
                const set = (id, v) => { $(id).value = v === null || v === undefined ? '' : v; };
                set('ct-pm-inst-name', inst.name);
                $('ct-pm-inst-type').value = inst.institution_type || 'educational';
                set('ct-pm-inst-address', inst.address);
                set('ct-pm-inst-city', inst.city);
                set('ct-pm-inst-state', inst.state);
                set('ct-pm-inst-campus-area', inst.campus_area);
                set('ct-pm-inst-builtup', inst.built_up_area);
                set('ct-pm-inst-students', inst.student_count);
                set('ct-pm-inst-faculty', inst.faculty_count);
                set('ct-pm-inst-population', inst.total_population);
                dirty.campus = false;
            }
            if (!editable) {
                const dash = (v) => (v === null || v === undefined || v === '') ? '—' : String(v);
                const rows = [
                    ['Institution', inst.name], ['Type', typeLabel(inst.institution_type)],
                    ['Address', inst.address], ['City', inst.city], ['State', inst.state],
                    ['Campus area', inst.campus_area !== null && inst.campus_area !== undefined ? `${inst.campus_area} acres` : null],
                    ['Built-up area', inst.built_up_area !== null && inst.built_up_area !== undefined ? `${inst.built_up_area} m²` : null],
                    ['Students', inst.student_count], ['Faculty & staff', inst.faculty_count],
                    ['Total population', inst.total_population]
                ];
                $('ct-pm-campus-dl').replaceChildren(...rows.flatMap(([k, v]) =>
                    [el('dt', { text: k }), el('dd', { text: dash(v) })]));
            }
        }
    }

    function render(s) {
        state = s;
        if (!root && !build()) return;
        root.hidden = !s.isSignedIn;
        if (!s.isSignedIn) { close(); return; }
        fill(false);
    }

    /* ------------------------------------------------------------------
       Saving
       ------------------------------------------------------------------ */

    // public.profiles: the "Users can update own profile" policy allows this
    // (the app reads full_name/phone from the same row).
    async function saveProfile(e) {
        e.preventDefault();
        const msg = $('ct-pm-profile-msg');
        const save = $('ct-pm-profile-save');
        const fullName = $('ct-pm-name').value.trim();
        const phone = $('ct-pm-phone').value.trim();
        if (fullName.length < 2) return show('Full name must be at least 2 characters.', false, msg);
        if (phone && !PHONE_RE.test(phone)) return show('Phone can only use digits, spaces, + - ( ) (6–20 characters).', false, msg);

        setBusy(save, true);
        try {
            const { error } = await sb.from('profiles')
                .update({ full_name: fullName, phone: phone || null })
                .eq('id', state.user.id)
                .select('id')
                .single();
            if (error) throw error;
            dirty.profile = false;
            await A.refresh();
            show('Saved ✓', true, msg);
        } catch (err) {
            show(A.friendlyError(err), false, msg);
        } finally {
            setBusy(save, false);
        }
    }

    function optionalNumber(id, label, integer) {
        const raw = $(id).value.trim();
        if (!raw) return { value: null };
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0 || (integer && !Number.isInteger(n))) {
            return { error: `${label} must be a ${integer ? 'whole ' : ''}number of 0 or more.` };
        }
        return { value: n };
    }

    // public.institutions: same column names the app's updateInstitution sends.
    // Only owner/admin pass the "Owners and admins can update institution" policy.
    async function saveCampus(e) {
        e.preventDefault();
        const msg = $('ct-pm-campus-msg');
        const save = $('ct-pm-campus-save');
        if (!canEditCampus(state)) return show('Only the campus owner or an admin can edit these details.', false, msg);

        const v = (id) => $(id).value.trim();
        const name = v('ct-pm-inst-name');
        if (!name) return show('Institution name is required.', false, msg);
        const nums = {
            campus_area: optionalNumber('ct-pm-inst-campus-area', 'Campus area', false),
            built_up_area: optionalNumber('ct-pm-inst-builtup', 'Built-up area', false),
            student_count: optionalNumber('ct-pm-inst-students', 'Students', true),
            faculty_count: optionalNumber('ct-pm-inst-faculty', 'Faculty & staff', true),
            total_population: optionalNumber('ct-pm-inst-population', 'Total population', true)
        };
        const bad = Object.values(nums).find(n => n.error);
        if (bad) return show(bad.error, false, msg);

        const payload = {
            name,
            institution_type: $('ct-pm-inst-type').value,
            address: v('ct-pm-inst-address'),
            city: v('ct-pm-inst-city'),
            state: v('ct-pm-inst-state'),
            campus_area: nums.campus_area.value,
            built_up_area: nums.built_up_area.value,
            student_count: nums.student_count.value,
            faculty_count: nums.faculty_count.value,
            total_population: nums.total_population.value
        };

        setBusy(save, true);
        try {
            const { error } = await sb.from('institutions')
                .update(payload)
                .eq('id', state.activeInstitution.id)
                .select('id')
                .single();
            if (error) {
                // 0 rows updated = the database policy refused the change.
                if (error.code === 'PGRST116') throw new Error('You do not have permission to edit this campus.');
                throw error;
            }
            dirty.campus = false;
            await A.refresh();
            show('Saved ✓', true, msg);
        } catch (err) {
            show(A.friendlyError(err), false, msg);
        } finally {
            setBusy(save, false);
        }
    }

    /* ------------------------------------------------------------------
       Start
       ------------------------------------------------------------------ */

    A.onChange(render);
    render(A.getState());
})();
