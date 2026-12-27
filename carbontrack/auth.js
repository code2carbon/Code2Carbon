/* ==========================================================================
   CarbonTrack / Code2Carbon — Website login (Supabase Auth)
   ==========================================================================
   Follows the mobile app's flow (see "How the app works" in CLAUDE.md).

   Needs, loaded BEFORE this file:
     1. supabase-js library (CDN)
     2. supabase-client.js   -> window.ctSupabase (the ONE shared client)

   What it does
   ------------
   • index.html login card: Sign in / Create account / Forgot password.
   • reset-password.html: choose a new password from the email link.
   • After sign-in: loads the user's campus (institution_members). With no
     campus it shows a popup: "Create a campus" (RPC
     create_institution_with_period) or "Join with invite code" (RPC
     accept_institution_invitation). Same calls as the app; no new SQL.
   • Navbar: "Name · Campus" + Logout while signed in, "Login" otherwise.

   For later steps (dashboard, report, ...):
     CTAuth.ready              Promise, resolves after the first auth check
     CTAuth.getState()         { session, user, displayName, memberships,
                                 activeMembership, activeInstitution, ... }
     CTAuth.onChange(fn)       called with getState() whenever it changes
     CTAuth.logout()
     CTAuth.openCampusSetup()
   ========================================================================== */

(function () {
    'use strict';

    const sb = window.ctSupabase || null;
    const cfg = window.ctSupabaseConfig || {};
    const initialHash = window.ctInitialHash || '';
    const REMEMBER_KEY = cfg.rememberKey || 'ct_remember_me';
    const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;   // same rule as the app
    const MIN_PASSWORD = 6;                         // same rule as the app

    const INSTITUTION_TYPES = [                     // same list as the app
        ['university', 'University / College'],
        ['school', 'School'],
        ['research_institute', 'Research Institute'],
        ['technical_campus', 'Technical / Engineering Campus'],
        ['educational', 'Other Educational Institution']
    ];

    const state = {
        session: null,
        user: null,
        displayName: '',
        memberships: [],
        activeMembership: null,
        membershipError: null,
        loading: false
    };
    const listeners = [];
    let loadedUserId = null;
    let campusPromptShown = false;
    let verifiedToastShown = false;
    let resolveReady;
    const ready = new Promise(res => { resolveReady = res; });

    /* ------------------------------------------------------------------
       Small helpers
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

    // Toasts reuse the site's existing #toast-container styles.
    function toast(message, type = 'info') {
        let box = $('toast-container');
        if (!box) {
            box = el('div', { id: 'toast-container', class: 'toast-container' });
            document.body.appendChild(box);
        }
        const t = el('div', { class: `toast toast-${type} ct-toast-${type}`, role: type === 'error' ? 'alert' : 'status' },
            [el('span', { text: message })]);
        box.appendChild(t);
        setTimeout(() => t.classList.add('show'), 50);
        setTimeout(() => {
            t.classList.remove('show');
            setTimeout(() => t.remove(), 400);
        }, type === 'error' ? 6500 : 4500);
    }

    // Absolute URL of another page in this site folder (for email links).
    function pageUrl(file) {
        return new URL(file, window.location.origin + window.location.pathname).href;
    }

    function hashParams(hash) {
        return new URLSearchParams((hash || '').replace(/^#/, ''));
    }

    function setBusy(button, busy, label) {
        if (!button) return;
        if (busy) {
            button.dataset.ctLabel = button.textContent;
            button.textContent = label;
            button.disabled = true;
        } else {
            if (button.dataset.ctLabel) button.textContent = button.dataset.ctLabel;
            button.disabled = false;
        }
    }

    // Plain-English text for Supabase Auth / database errors.
    function friendlyError(err) {
        const msg = String((err && err.message) || '');
        const code = (err && err.code) || '';
        const status = err && typeof err.status === 'number' ? err.status : null;

        if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
            return 'Wrong email or password. Please check both and try again (or use "Forgot password?").';
        }
        if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) {
            return 'Your email is not verified yet. Open the verification link we emailed you, then sign in.';
        }
        if (code === 'user_already_exists' || /already registered|already exists/i.test(msg)) {
            return 'An account with this email already exists. Please sign in instead.';
        }
        if (code === 'weak_password' || /password should be|weak password/i.test(msg)) {
            return msg || 'That password is too weak. Please choose a stronger one.';
        }
        if (code === 'same_password' || /different from the old/i.test(msg)) {
            return 'Your new password must be different from your old one.';
        }
        if (code === 'over_email_send_rate_limit' || status === 429 || /rate limit|too many/i.test(msg)) {
            return 'Too many attempts. Please wait a minute and try again.';
        }
        if (code === '42501' || /permission denied|row-level security/i.test(msg)) {
            return 'You do not have permission for this action.';
        }
        if ((err && err.name === 'AuthRetryableFetchError') || status === 0 ||
            /failed to fetch|networkerror|load failed|fetch failed/i.test(msg)) {
            return "Can't reach the CarbonTrack server. Please check your internet connection.";
        }
        // Database functions raise readable messages (e.g. "This invitation has been revoked").
        return msg || 'Something went wrong. Please try again.';
    }

    function notConfigured() {
        return 'Login is unavailable right now (could not connect to Supabase). Please refresh the page.';
    }

    /* ------------------------------------------------------------------
       State and public API
       ------------------------------------------------------------------ */

    function getState() {
        const active = state.activeMembership;
        return {
            session: state.session,
            user: state.user,
            isSignedIn: !!state.session,
            displayName: state.displayName,
            email: state.user ? state.user.email : null,
            memberships: state.memberships.slice(),
            activeMembership: active,
            activeInstitution: active ? active.institutions : null,
            role: active ? active.role : null,
            hasCampus: !!active,
            membershipError: state.membershipError,
            loading: state.loading
        };
    }

    function emit() {
        const snapshot = getState();
        renderNavbar(snapshot);
        renderLoginCard(snapshot);
        listeners.forEach(fn => {
            try { fn(snapshot); } catch (e) { console.error('[CTAuth] listener error', e); }
        });
    }

    function activeKey(userId) {
        return `ct_active_institution:${userId}`;
    }

    function rememberActiveInstitution(userId, institutionId) {
        try { localStorage.setItem(activeKey(userId), institutionId); } catch (e) { /* ignore */ }
    }

    /* ------------------------------------------------------------------
       Loading the signed-in user's profile and campus
       ------------------------------------------------------------------ */

    function fallbackName(user) {
        const meta = (user.user_metadata && user.user_metadata.full_name) || '';
        if (meta.trim()) return meta.trim();
        const email = user.email || '';
        return email.includes('@') ? email.split('@')[0] : 'Assessor';
    }

    // Same as the app's fetchOrEnsureProfile: read profiles, create it if missing.
    async function loadProfileName(user) {
        const fallback = fallbackName(user);
        try {
            const { data, error } = await sb.from('profiles')
                .select('id, full_name').eq('id', user.id).maybeSingle();
            if (error) throw error;
            if (data) return (data.full_name || '').trim() || fallback;

            const ins = await sb.from('profiles')
                .upsert({ id: user.id, full_name: fallback }, { onConflict: 'id' })
                .select('id, full_name').maybeSingle();
            if (ins.error) throw ins.error;
            return (ins.data && ins.data.full_name) || fallback;
        } catch (e) {
            console.warn('[CTAuth] profile notice:', e);
            return fallback;
        }
    }

    // Same query as the app's fetchActiveMemberships.
    async function loadMemberships(userId) {
        const { data, error } = await sb.from('institution_members')
            .select('id, institution_id, user_id, role, status, joined_at, institutions(*)')
            .eq('user_id', userId)
            .eq('status', 'active')
            .order('joined_at', { ascending: true });
        if (error) throw error;
        return (data || []).filter(m => m.status === 'active' && m.institutions);
    }

    async function refreshUserContext({ promptForCampus = true } = {}) {
        const user = state.user;
        if (!user) return;
        state.loading = true;
        state.membershipError = null;
        emit();

        state.displayName = await loadProfileName(user);
        try {
            state.memberships = await loadMemberships(user.id);
        } catch (e) {
            console.error('[CTAuth] could not load campus memberships:', e);
            state.memberships = [];
            state.membershipError = 'Could not load your campus: ' + friendlyError(e);
            toast(state.membershipError, 'error');
        }

        // Pick the last-used campus (like the app), otherwise the first one.
        let saved = null;
        try { saved = localStorage.getItem(activeKey(user.id)); } catch (e) { /* ignore */ }
        state.activeMembership =
            state.memberships.find(m => m.institution_id === saved) ||
            state.memberships[0] || null;
        if (state.activeMembership) {
            rememberActiveInstitution(user.id, state.activeMembership.institution_id);
        }

        state.loading = false;
        emit();

        if (promptForCampus && !state.activeMembership && !state.membershipError &&
            !isResetPage() && !campusPromptShown) {
            campusPromptShown = true;
            openCampusSetup();
        }
    }

    /* ------------------------------------------------------------------
       Auth state changes (sign in / out / refresh / email links)
       ------------------------------------------------------------------ */

    function handleAuthEvent(event, session) {
        state.session = session || null;
        state.user = session ? session.user : null;

        if (!session) {
            loadedUserId = null;
            campusPromptShown = false;
            state.displayName = '';
            state.memberships = [];
            state.activeMembership = null;
            state.membershipError = null;
            closeCampusModal();
            emit();
            resolveReady(getState());
            if (event === 'SIGNED_OUT') toast('You have been logged out.', 'success');
            return;
        }

        // Email-verification link just signed this user in. (SIGNED_IN can fire
        // before this file subscribes, so INITIAL_SESSION counts too; once only.)
        if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && !verifiedToastShown &&
            hashParams(initialHash).get('type') === 'signup') {
            verifiedToastShown = true;
            toast('Your email is verified. Welcome to CarbonTrack!', 'success');
        }

        if (session.user.id !== loadedUserId || event === 'USER_UPDATED') {
            loadedUserId = session.user.id;
            refreshUserContext().finally(() => resolveReady(getState()));
        } else {
            emit();
            resolveReady(getState());
        }
    }

    async function logout() {
        if (!sb) { toast(notConfigured(), 'error'); return; }
        // scope 'local' = sign out of this browser only (not the phone app).
        const { error } = await sb.auth.signOut({ scope: 'local' });
        if (error) toast(friendlyError(error), 'error');
    }

    /* ------------------------------------------------------------------
       Navbar
       ------------------------------------------------------------------ */

    function navLinks() {
        const links = [];
        const desktop = $('login-nav-trigger');
        if (desktop) links.push(desktop);
        document.querySelectorAll('.nav-btn-login-mobile').forEach(a => links.push(a));
        return links;
    }

    function wireNavbar() {
        navLinks().forEach(link => {
            link.dataset.ctHref = link.getAttribute('href') || 'index.html#login';
            link.dataset.ctText = link.textContent.trim() || 'Login';
            link.addEventListener('click', (e) => {
                if (link.dataset.ctAction === 'logout') {
                    e.preventDefault();
                    logout();
                }
            });
        });
    }

    function renderNavbar(s) {
        const desktop = $('login-nav-trigger');
        let chip = $('ct-nav-user');

        if (s.isSignedIn && desktop && !chip) {
            chip = el('button', { type: 'button', id: 'ct-nav-user', class: 'ct-nav-user' });
            chip.addEventListener('click', () => {
                if (!getState().hasCampus) openCampusSetup();
            });
            desktop.parentNode.insertBefore(chip, desktop);
        }
        if (chip) {
            chip.hidden = !s.isSignedIn;
            if (s.isSignedIn) {
                const campus = s.activeInstitution ? s.activeInstitution.name
                    : (s.loading ? 'Loading…' : 'Set up campus');
                chip.textContent = `${s.displayName || s.email} · ${campus}`;
                chip.title = s.hasCampus
                    ? `Signed in as ${s.email} (${s.role}) at ${campus}`
                    : 'Your account is not linked to a campus yet. Click to set one up.';
                chip.classList.toggle('ct-nav-user-action', !s.hasCampus && !s.loading);
            }
        }

        navLinks().forEach(link => {
            if (s.isSignedIn) {
                link.textContent = link.classList.contains('nav-btn-login-mobile')
                    ? `Logout (${s.displayName || s.email})` : 'Logout';
                link.setAttribute('href', '#');
                link.dataset.ctAction = 'logout';
            } else {
                link.textContent = link.dataset.ctText || 'Login';
                link.setAttribute('href', link.dataset.ctHref || 'index.html#login');
                delete link.dataset.ctAction;
            }
        });
    }

    /* ------------------------------------------------------------------
       Login card on index.html: Sign in / Create account / Forgot password
       ------------------------------------------------------------------ */

    let mode = 'signin';

    function card() {
        const form = $('login-form');
        return form ? {
            form,
            card: form.closest('.login-card'),
            title: $('auth-title'),
            subtitle: $('auth-subtitle'),
            status: $('auth-status'),
            nameGroup: $('signup-name-group'),
            name: $('signup-name'),
            email: $('login-email'),
            passwordGroup: $('login-password-group'),
            password: $('login-password'),
            actionsRow: $('login-actions-row'),
            remember: $('remember-me'),
            forgot: form.querySelector('.forgot-pass'),
            submit: $('auth-submit') || form.querySelector('button[type="submit"]'),
            switchText: $('auth-switch-text'),
            divider: form.closest('.login-card').querySelector('.divider'),
            google: $('btn-google-login')
        } : null;
    }

    // Message box inside the card. `action` = optional { label, onClick } link.
    function setStatus(text, kind = 'info', action = null) {
        const c = card();
        if (!c || !c.status) { if (text) toast(text, kind === 'error' ? 'error' : 'info'); return; }
        c.status.replaceChildren();
        if (!text) { c.status.hidden = true; return; }
        c.status.className = `ct-auth-status ct-auth-status-${kind}`;
        c.status.append(el('span', { text }));
        if (action) {
            c.status.append(' ', el('a', {
                href: '#', class: 'ct-auth-status-action', text: action.label,
                onclick: (e) => { e.preventDefault(); action.onClick(); }
            }));
        }
        c.status.hidden = false;
    }

    function setSwitchText(prefix, label, target) {
        const c = card();
        if (!c || !c.switchText) return;
        c.switchText.replaceChildren(prefix + ' ',
            el('a', { href: '#', 'data-auth-mode': target, text: label }));
    }

    function setMode(next, { keepStatus = false } = {}) {
        const c = card();
        if (!c) return;
        mode = next;
        if (!keepStatus) setStatus('');

        const isSignup = mode === 'signup';
        const isForgot = mode === 'forgot';

        c.nameGroup.hidden = !isSignup;
        c.passwordGroup.hidden = isForgot;
        c.actionsRow.hidden = isSignup || isForgot;
        c.password.autocomplete = isSignup ? 'new-password' : 'current-password';

        if (isSignup) {
            c.title.textContent = 'Create your account';
            c.subtitle.textContent = 'Use the same account in the CarbonTrack app and website';
            c.submit.textContent = 'Create Account';
            setSwitchText('Already have an account?', 'Sign in', 'signin');
        } else if (isForgot) {
            c.title.textContent = 'Reset your password';
            c.subtitle.textContent = "Enter your email and we'll send you a reset link";
            c.submit.textContent = 'Send Reset Link';
            setSwitchText('Remembered it?', 'Back to sign in', 'signin');
        } else {
            c.title.textContent = 'Welcome Back';
            c.subtitle.textContent = 'Access your personal carbon assessment tracker';
            c.submit.textContent = 'Sign In';
            setSwitchText("Don't have a profile yet?", 'Create account', 'signup');
        }
    }

    async function resendVerification(email) {
        const { error } = await sb.auth.resend({
            type: 'signup',
            email,
            options: { emailRedirectTo: pageUrl('index.html') }
        });
        if (error) setStatus(friendlyError(error), 'error');
        else setStatus(`We sent a new verification link to ${email}. Check your inbox (and spam folder).`, 'success');
    }

    async function onSubmit(e) {
        e.preventDefault();
        const c = card();
        if (!sb) { setStatus(notConfigured(), 'error'); return; }

        const email = c.email.value.trim().toLowerCase();
        const password = c.password.value;
        if (!email) { setStatus('Please enter your email address.', 'error'); c.email.focus(); return; }
        if (!EMAIL_RE.test(email)) { setStatus('Please enter a valid email address.', 'error'); c.email.focus(); return; }

        if (mode === 'forgot') return doForgot(c, email);

        if (mode === 'signup') {
            const name = c.name.value.trim();
            if (name.length < 2) { setStatus('Please enter your full name (at least 2 characters).', 'error'); c.name.focus(); return; }
            if (password.length < MIN_PASSWORD) { setStatus(`Password must be at least ${MIN_PASSWORD} characters.`, 'error'); c.password.focus(); return; }
            return doSignup(c, name, email, password);
        }

        if (!password) { setStatus('Please enter your password.', 'error'); c.password.focus(); return; }
        return doSignin(c, email, password);
    }

    async function doSignin(c, email, password) {
        try { localStorage.setItem(REMEMBER_KEY, c.remember && !c.remember.checked ? '0' : '1'); } catch (e) { /* ignore */ }
        setStatus('');
        setBusy(c.submit, true, 'Signing in…');
        try {
            const { error } = await sb.auth.signInWithPassword({ email, password });
            if (error) throw error;
            c.form.reset();
            if (c.remember) c.remember.checked = true;
            toast('Signed in successfully. Welcome back!', 'success');
        } catch (err) {
            const unverified = err && (err.code === 'email_not_confirmed' || /email not confirmed/i.test(err.message || ''));
            setStatus(friendlyError(err), 'error',
                unverified ? { label: 'Resend verification email', onClick: () => resendVerification(email) } : null);
        } finally {
            setBusy(c.submit, false);
        }
    }

    async function doSignup(c, name, email, password) {
        setStatus('');
        setBusy(c.submit, true, 'Creating account…');
        try {
            const { data, error } = await sb.auth.signUp({
                email,
                password,
                options: {
                    data: { full_name: name },              // same metadata as the app
                    emailRedirectTo: pageUrl('index.html')  // the verify link returns here
                }
            });
            if (error) throw error;
            if (!data || !data.user) throw new Error('Registration could not be completed. Please try again.');

            if (data.session) {
                // Only happens if email confirmation is switched off in Supabase.
                toast(`Account created. Welcome, ${name}!`, 'success');
                return;
            }
            setMode('signin');
            c.email.value = email;
            c.password.value = '';
            setStatus(`Check your email to verify your account. We sent a link to ${email}. ` +
                      'After you click it, come back here and sign in.', 'success');
        } catch (err) {
            setStatus(friendlyError(err), 'error');
        } finally {
            setBusy(c.submit, false);
        }
    }

    async function doForgot(c, email) {
        setStatus('');
        setBusy(c.submit, true, 'Sending…');
        try {
            const { error } = await sb.auth.resetPasswordForEmail(email, {
                redirectTo: pageUrl('reset-password.html')
            });
            if (error) throw error;
            // Same message whether or not the account exists (privacy), like the app.
            setMode('signin', { keepStatus: true });
            c.email.value = email;
            setStatus(`If an account exists for ${email}, a password reset link has been sent. ` +
                      'Check your inbox (and spam folder).', 'success');
        } catch (err) {
            setStatus(friendlyError(err), 'error');
        } finally {
            setBusy(c.submit, false);
        }
    }

    function ensureSignedInPanel(c) {
        let panel = $('ct-auth-signed-in');
        if (panel) return panel;
        panel = el('div', { id: 'ct-auth-signed-in', class: 'ct-auth-signed-in', hidden: true }, [
            el('p', { class: 'ct-auth-signed-in-who' }),
            el('p', { class: 'ct-auth-signed-in-campus' }),
            el('div', { class: 'ct-auth-signed-in-actions' }, [
                el('button', { type: 'button', class: 'btn btn-primary btn-block', id: 'ct-auth-setup-btn',
                    text: 'Set up your campus', onclick: () => openCampusSetup() }),
                el('button', { type: 'button', class: 'btn btn-secondary btn-block', id: 'ct-auth-logout-btn',
                    text: 'Log out', onclick: () => logout() })
            ])
        ]);
        c.form.parentNode.insertBefore(panel, c.form);
        return panel;
    }

    function renderLoginCard(s) {
        const c = card();
        if (!c) return;
        const panel = ensureSignedInPanel(c);
        const signedIn = s.isSignedIn;

        [c.form, c.divider, c.google, c.switchText].forEach(n => { if (n) n.hidden = signedIn; });
        panel.hidden = !signedIn;

        if (signedIn) {
            setStatus('');
            c.title.textContent = "You're signed in";
            c.subtitle.textContent = 'Your CarbonTrack account is active on this browser';
            panel.querySelector('.ct-auth-signed-in-who').textContent =
                `${s.displayName || 'Signed in'} (${s.email})`;
            panel.querySelector('.ct-auth-signed-in-campus').textContent = s.loading
                ? 'Loading your campus…'
                : (s.hasCampus
                    ? `Campus: ${s.activeInstitution.name} · Role: ${s.role}`
                    : (s.membershipError || 'Your account is not linked to a campus yet.'));
            $('ct-auth-setup-btn').hidden = s.hasCampus || s.loading;
        } else if (c.title.textContent === "You're signed in") {
            setMode('signin');
        }
    }

    function wireLoginCard() {
        const c = card();
        if (!c) return;
        c.form.addEventListener('submit', onSubmit);
        if (c.forgot) {
            c.forgot.addEventListener('click', (e) => { e.preventDefault(); setMode('forgot'); c.email.focus(); });
        }
        if (c.switchText) {
            c.switchText.addEventListener('click', (e) => {
                const a = e.target.closest('[data-auth-mode]');
                if (!a) return;
                e.preventDefault();
                setMode(a.getAttribute('data-auth-mode'));
                (mode === 'signup' ? c.name : c.email).focus();
            });
        }
        if (c.google) {
            c.google.disabled = true;
            c.google.addEventListener('click', (e) => { e.preventDefault(); toast('Google sign-in is coming soon.', 'info'); });
        }
        setMode('signin');

        // Expired / invalid verification link (Supabase reports it in the URL).
        const hp = hashParams(initialHash);
        if (hp.get('error_code') || hp.get('error')) {
            const expired = hp.get('error_code') === 'otp_expired';
            setStatus(expired
                ? 'That email link is invalid or has expired. Sign in to get a new verification link, or use "Forgot password?".'
                : (hp.get('error_description') || 'That email link could not be used.').replace(/\+/g, ' '), 'error');
            const section = $('login');
            if (section) section.scrollIntoView();
        }
    }

    /* ------------------------------------------------------------------
       Campus setup popup: Create a campus / Join with invite code
       ------------------------------------------------------------------ */

    let modal = null;

    function defaultPeriod(now = new Date()) {   // same April–March rule as the app
        const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        return {
            name: `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`,
            start: `${y}-04-01`,
            end: `${y + 1}-03-31`
        };
    }

    function field(id, label, input, hint) {
        return el('div', { class: 'form-control ct-field' }, [
            el('label', { for: id, text: label }), input,
            hint ? el('small', { class: 'ct-field-hint', text: hint }) : ''
        ]);
    }

    function textInput(id, attrs) {
        return el('input', Object.assign({ id, type: 'text' }, attrs || {}));
    }

    function buildModal() {
        const p = defaultPeriod();
        const typeSelect = el('select', { id: 'ct-inst-type' },
            INSTITUTION_TYPES.map(([v, l]) => el('option', { value: v, text: l })));

        const createForm = el('form', { id: 'ct-create-form', class: 'ct-modal-form', novalidate: true }, [
            el('p', { class: 'ct-modal-section', text: 'Required' }),
            field('ct-inst-name', 'Institution Name *', textInput('ct-inst-name', { required: true, autocomplete: 'organization' })),
            field('ct-inst-type', 'Institution Type *', typeSelect),
            el('p', { class: 'ct-modal-section', text: 'Reporting period' }),
            field('ct-period-name', 'Reporting Period Name *', textInput('ct-period-name', { value: p.name, required: true })),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-period-start', 'Start Date *', el('input', { id: 'ct-period-start', type: 'date', value: p.start, required: true })),
                field('ct-period-end', 'End Date *', el('input', { id: 'ct-period-end', type: 'date', value: p.end, required: true }))
            ]),
            el('p', { class: 'ct-modal-section', text: 'Address & contact (optional)' }),
            field('ct-inst-address', 'Street / Campus Address', textInput('ct-inst-address', { autocomplete: 'street-address' })),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-inst-city', 'City', textInput('ct-inst-city')),
                field('ct-inst-state', 'State', textInput('ct-inst-state'))
            ]),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-inst-country', 'Country', textInput('ct-inst-country', { value: 'India' })),
                field('ct-inst-pincode', 'Pincode / ZIP', textInput('ct-inst-pincode'))
            ]),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-inst-email', 'Contact Email', el('input', { id: 'ct-inst-email', type: 'email' })),
                field('ct-inst-phone', 'Contact Phone', el('input', { id: 'ct-inst-phone', type: 'tel' }))
            ]),
            field('ct-inst-website', 'Website', el('input', { id: 'ct-inst-website', type: 'url', placeholder: 'https://' })),
            el('p', { class: 'ct-modal-section', text: 'Campus size (optional — used for per-person and per-m² figures)' }),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-inst-campus-area', 'Campus Area (Acres)', el('input', { id: 'ct-inst-campus-area', type: 'number', min: '0', step: 'any' })),
                field('ct-inst-builtup', 'Built-up Area (m²)', el('input', { id: 'ct-inst-builtup', type: 'number', min: '0', step: 'any' }))
            ]),
            el('div', { class: 'ct-grid-2' }, [
                field('ct-inst-students', 'Students', el('input', { id: 'ct-inst-students', type: 'number', min: '0', step: '1' })),
                field('ct-inst-faculty', 'Faculty & Staff', el('input', { id: 'ct-inst-faculty', type: 'number', min: '0', step: '1' }))
            ]),
            field('ct-inst-population', 'Total Campus Population', el('input', { id: 'ct-inst-population', type: 'number', min: '0', step: '1' })),
            el('div', { class: 'ct-modal-error', id: 'ct-create-error', role: 'alert', hidden: true }),
            el('div', { class: 'ct-modal-actions' }, [
                el('button', { type: 'button', class: 'btn btn-secondary', text: 'Back', onclick: () => showView('choose') }),
                el('button', { type: 'submit', class: 'btn btn-primary', id: 'ct-create-submit', text: 'Create Campus' })
            ])
        ]);
        createForm.addEventListener('submit', submitCreate);

        const joinForm = el('form', { id: 'ct-join-form', class: 'ct-modal-form', novalidate: true }, [
            el('div', { id: 'ct-pending-invites', class: 'ct-pending', hidden: true }),
            field('ct-invite-token', 'Invitation Code *',
                textInput('ct-invite-token', { required: true, autocomplete: 'off', spellcheck: 'false', placeholder: 'Paste the code you were given' }),
                'Ask the campus owner or admin to create an invite for your email in the CarbonTrack app and send you the code.'),
            el('div', { class: 'ct-modal-error', id: 'ct-join-error', role: 'alert', hidden: true }),
            el('div', { class: 'ct-modal-actions' }, [
                el('button', { type: 'button', class: 'btn btn-secondary', text: 'Back', onclick: () => showView('choose') }),
                el('button', { type: 'submit', class: 'btn btn-primary', id: 'ct-join-submit', text: 'Join Campus' })
            ])
        ]);
        joinForm.addEventListener('submit', submitJoin);

        const choose = el('div', { class: 'ct-modal-view', 'data-view': 'choose' }, [
            el('p', { class: 'ct-modal-lead', text: "Your account isn't linked to a campus yet. Choose one option:" }),
            el('div', { class: 'ct-choice-grid' }, [
                el('button', { type: 'button', class: 'ct-choice', onclick: () => showView('create') }, [
                    el('strong', { text: 'Create a campus' }),
                    el('span', { text: 'Register your institution. You become its owner.' })
                ]),
                el('button', { type: 'button', class: 'ct-choice', onclick: () => showView('join') }, [
                    el('strong', { text: 'Join with invite code' }),
                    el('span', { text: 'Use the code a campus owner or admin gave you.' })
                ])
            ]),
            el('p', { class: 'ct-modal-hint', id: 'ct-choose-invite-hint', hidden: true })
        ]);

        modal = el('div', { class: 'ct-modal-overlay', id: 'ct-campus-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ct-campus-title', hidden: true }, [
            el('div', { class: 'ct-modal-card' }, [
                el('div', { class: 'ct-modal-header' }, [
                    el('h3', { id: 'ct-campus-title', text: 'Set up your campus' }),
                    el('button', { type: 'button', class: 'ct-modal-close', 'aria-label': 'Close', text: '×', onclick: closeCampusModal })
                ]),
                choose,
                el('div', { class: 'ct-modal-view', 'data-view': 'create', hidden: true }, [createForm]),
                el('div', { class: 'ct-modal-view', 'data-view': 'join', hidden: true }, [joinForm])
            ])
        ]);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeCampusModal(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal && !modal.hidden) closeCampusModal(); });
        document.body.appendChild(modal);
    }

    function showView(name) {
        const titles = { choose: 'Set up your campus', create: 'Create a campus', join: 'Join with invite code' };
        modal.querySelectorAll('.ct-modal-view').forEach(v => { v.hidden = v.dataset.view !== name; });
        $('ct-campus-title').textContent = titles[name];
        const first = name === 'create' ? $('ct-inst-name') : (name === 'join' ? $('ct-invite-token') : null);
        if (first) first.focus();
    }

    function openCampusSetup() {
        if (!sb || !state.user) { toast('Please sign in first.', 'info'); return; }
        if (!modal) buildModal();
        modal.hidden = false;
        document.body.classList.add('ct-modal-open');
        showView('choose');
        loadPendingInvites();
    }

    function closeCampusModal() {
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        document.body.classList.remove('ct-modal-open');
    }

    // Same RPC as the app: invitations addressed to the signed-in email.
    async function loadPendingInvites() {
        const box = $('ct-pending-invites');
        const hint = $('ct-choose-invite-hint');
        try {
            const { data, error } = await sb.rpc('get_my_pending_invitations');
            if (error) throw error;
            const invites = data || [];
            box.replaceChildren();
            box.hidden = invites.length === 0;
            hint.hidden = invites.length === 0;
            if (!invites.length) return;
            hint.textContent = `You have ${invites.length} pending invitation${invites.length > 1 ? 's' : ''}. Choose "Join with invite code" and paste the code you were sent.`;
            box.append(el('p', { class: 'ct-pending-title', text: 'Invitations for your email' }));
            invites.forEach(inv => {
                const expires = inv.expires_at ? new Date(inv.expires_at).toLocaleDateString() : '';
                box.append(el('div', { class: 'ct-pending-item', text:
                    `${inv.institution_name || 'A campus'} — role: ${inv.role}${expires ? ` (expires ${expires})` : ''}` }));
            });
        } catch (e) {
            console.warn('[CTAuth] pending invitations notice:', e);
            box.hidden = true;
            hint.hidden = true;
        }
    }

    function showFormError(id, text) {
        const box = $(id);
        box.textContent = text || '';
        box.hidden = !text;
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

    async function submitCreate(e) {
        e.preventDefault();
        showFormError('ct-create-error', '');
        const v = (id) => $(id).value.trim();

        const name = v('ct-inst-name');
        if (!name) return showFormError('ct-create-error', 'Institution name is required.');
        const periodName = v('ct-period-name');
        if (!periodName) return showFormError('ct-create-error', 'Reporting period name is required.');
        const start = v('ct-period-start');
        const end = v('ct-period-end');
        if (!start || !end) return showFormError('ct-create-error', 'Please choose the period start and end dates.');
        if (end <= start) return showFormError('ct-create-error', 'Period end date must be after the start date.');
        const contactEmail = v('ct-inst-email');
        if (contactEmail && !EMAIL_RE.test(contactEmail)) return showFormError('ct-create-error', 'Contact email is not a valid email address.');

        const nums = {
            p_campus_area: optionalNumber('ct-inst-campus-area', 'Campus area', false),
            p_built_up_area: optionalNumber('ct-inst-builtup', 'Built-up area', false),
            p_student_count: optionalNumber('ct-inst-students', 'Students', true),
            p_faculty_count: optionalNumber('ct-inst-faculty', 'Faculty & staff', true),
            p_total_population: optionalNumber('ct-inst-population', 'Total population', true)
        };
        const bad = Object.values(nums).find(n => n.error);
        if (bad) return showFormError('ct-create-error', bad.error);

        // Exactly the parameters the app sends to create_institution_with_period.
        const params = {
            p_name: name,
            p_institution_type: $('ct-inst-type').value,
            p_address: v('ct-inst-address'),
            p_city: v('ct-inst-city'),
            p_state: v('ct-inst-state'),
            p_country: v('ct-inst-country') || 'India',
            p_pincode: v('ct-inst-pincode'),
            p_contact_email: contactEmail,
            p_contact_phone: v('ct-inst-phone'),
            p_website: v('ct-inst-website') || null,
            p_campus_area: nums.p_campus_area.value,
            p_built_up_area: nums.p_built_up_area.value,
            p_student_count: nums.p_student_count.value,
            p_faculty_count: nums.p_faculty_count.value,
            p_total_population: nums.p_total_population.value,
            p_period_name: periodName,
            p_period_start_date: start,
            p_period_end_date: end
        };

        const btn = $('ct-create-submit');
        setBusy(btn, true, 'Creating…');
        try {
            const { data, error } = await sb.rpc('create_institution_with_period', params);
            if (error) throw error;
            const inst = data && data.institution;
            if (inst && inst.id) rememberActiveInstitution(state.user.id, inst.id);
            closeCampusModal();
            $('ct-create-form').reset();
            await refreshUserContext({ promptForCampus: false });
            toast(`Campus "${(inst && inst.name) || name}" created. You are its owner.`, 'success');
        } catch (err) {
            showFormError('ct-create-error', friendlyError(err));
        } finally {
            setBusy(btn, false);
        }
    }

    async function submitJoin(e) {
        e.preventDefault();
        showFormError('ct-join-error', '');
        const token = $('ct-invite-token').value.trim();
        if (!token) return showFormError('ct-join-error', 'Please paste your invitation code.');
        if (token.length < 16) return showFormError('ct-join-error', 'That code looks too short. Please paste the full invitation code.');

        const btn = $('ct-join-submit');
        setBusy(btn, true, 'Joining…');
        try {
            const { data, error } = await sb.rpc('accept_institution_invitation', { p_token: token });
            if (error) throw error;
            const inst = (data && data.institution) || {};
            const role = (data && data.membership && data.membership.role) || 'member';
            if (inst.id) rememberActiveInstitution(state.user.id, inst.id);
            closeCampusModal();
            $('ct-join-form').reset();
            await refreshUserContext({ promptForCampus: false });
            toast(`You joined ${inst.name || 'the campus'} as ${role}.`, 'success');
        } catch (err) {
            showFormError('ct-join-error', friendlyError(err));
        } finally {
            setBusy(btn, false);
        }
    }

    /* ------------------------------------------------------------------
       reset-password.html
       ------------------------------------------------------------------ */

    function isResetPage() {
        return !!$('reset-password-form');
    }

    function wireResetPage() {
        const form = $('reset-password-form');
        if (!form) return;
        const checking = $('reset-checking');
        const message = $('reset-message');
        const messageText = $('reset-message-text');
        const pass = $('reset-new-password');
        const confirm = $('reset-confirm-password');
        const submit = $('reset-submit');

        function showMessage(text, kind) {
            checking.hidden = true;
            form.hidden = true;
            messageText.textContent = text;
            message.className = `ct-auth-status ct-auth-status-${kind}`;
            message.hidden = false;
        }

        if (!sb) { showMessage(notConfigured(), 'error'); return; }

        const hp = hashParams(initialHash);
        if (hp.get('error_code') || hp.get('error')) {
            showMessage('This password reset link is invalid or has expired (it may already have been used). ' +
                        'Go back to the login page and click "Forgot password?" to get a new one.', 'error');
            return;
        }
        let recovery = hp.get('type') === 'recovery';
        let decided = false;

        function decide(session) {
            if (decided) return;
            decided = true;
            if (session && recovery) {
                checking.hidden = true;
                form.hidden = false;
                pass.focus();
            } else {
                showMessage('Please open this page using the "Reset password" link in your email. ' +
                            'Need a new link? Use "Forgot password?" on the login page.', 'error');
            }
        }

        sb.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') recovery = true;
            if (event === 'PASSWORD_RECOVERY' || event === 'INITIAL_SESSION') {
                setTimeout(() => decide(session), 0);
            }
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const status = $('reset-status');
            const fail = (t) => { status.textContent = t; status.hidden = false; };
            status.hidden = true;
            if (pass.value.length < MIN_PASSWORD) return fail(`Your new password must be at least ${MIN_PASSWORD} characters.`);
            if (pass.value !== confirm.value) return fail('The two passwords do not match.');

            setBusy(submit, true, 'Saving…');
            try {
                const { error } = await sb.auth.updateUser({ password: pass.value });
                if (error) throw error;
                form.reset();
                showMessage('Your password has been changed and you are now signed in.', 'success');
                $('reset-home-link').hidden = false;
            } catch (err) {
                fail(friendlyError(err));
            } finally {
                setBusy(submit, false);
            }
        });
    }

    /* ------------------------------------------------------------------
       Start-up
       ------------------------------------------------------------------ */

    function init() {
        wireNavbar();
        wireLoginCard();
        wireResetPage();

        if (!sb) {
            console.warn('[CTAuth] ' + (cfg.problem || 'Supabase client missing.'));
            emit();
            resolveReady(getState());
            return;
        }

        // Fires once on load (INITIAL_SESSION, which also restores the session
        // after a refresh) and on every sign-in / sign-out, even from other tabs.
        // Supabase calls must not be awaited inside this callback, hence setTimeout.
        sb.auth.onAuthStateChange((event, session) => {
            setTimeout(() => handleAuthEvent(event, session), 0);
        });
    }

    window.CTAuth = {
        ready,
        getState,
        onChange(fn) { if (typeof fn === 'function') listeners.push(fn); },
        logout,
        openCampusSetup,
        refresh: () => refreshUserContext({ promptForCampus: false })
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
