/* ==========================================================================
   CarbonTrack / Code2Carbon — Shared Supabase connection
   ==========================================================================
   The ONE place that holds the Supabase project URL and publishable key.
   It is the same project the Code2Carbon mobile app uses.

   Load order on every page that needs Supabase:
     1. supabase-js library (CDN <script>)
     2. supabase-client.js  (this file)
     3. everything else (script.js, calculator.js, report-generator.js, ...)

   It provides:
     window.ctSupabase        the shared client (null if it could not be created)
     window.ctSupabaseConfig  { isConfigured, url, publishableKey, problem }

   The publishable key is meant to be public; Row Level Security decides what
   it may read or write. NEVER put a service_role or sb_secret_ key here.
   ========================================================================== */

(function () {
    'use strict';

    const SUPABASE_URL = 'https://fggmzmhznyruueiouhvz.supabase.co';
    const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_N8Vz2cICuvNovpPAn-b2oA_uyr178H3';

    // Save the address-bar "#..." part BEFORE Supabase reads and clears it.
    // Email links (verify account / reset password) put their result there,
    // e.g. "#access_token=...&type=recovery" or "#error_code=otp_expired".
    window.ctInitialHash = window.location.hash || '';

    // "Remember me": ticked (or never chosen) = stay signed in after the
    // browser is closed (localStorage). Unticked = signed in only until the
    // browser is closed (sessionStorage). A page refresh keeps you signed in
    // either way. auth.js writes the choice to REMEMBER_KEY before signing in.
    const REMEMBER_KEY = 'ct_remember_me';
    function safe(fn, fallback) {
        try { return fn(); } catch (e) { return fallback; }
    }
    const authStorage = {
        getItem(key) {
            return safe(() => window.localStorage.getItem(key), null) ??
                   safe(() => window.sessionStorage.getItem(key), null);
        },
        setItem(key, value) {
            const remember = safe(() => window.localStorage.getItem(REMEMBER_KEY), null) !== '0';
            const keep = remember ? window.localStorage : window.sessionStorage;
            const drop = remember ? window.sessionStorage : window.localStorage;
            safe(() => keep.setItem(key, value));
            safe(() => drop.removeItem(key));
        },
        removeItem(key) {
            safe(() => window.localStorage.removeItem(key));
            safe(() => window.sessionStorage.removeItem(key));
        }
    };

    let client = null;
    let problem = null;

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        problem = 'The Supabase library did not load (check the supabase-js <script> tag and your internet connection).';
    } else if (SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_')) {
        problem = 'A secret key was placed in supabase-client.js. Use the publishable key instead.';
    } else {
        try {
            // Stored as window.ctSupabase, NOT window.supabase: window.supabase
            // is the library itself.
            client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
                auth: {
                    persistSession: true,     // stay signed in after a refresh
                    autoRefreshToken: true,
                    detectSessionInUrl: true, // finish verify-email / reset-password links
                    storage: authStorage      // honours "Remember me" (see above)
                }
            });
        } catch (e) {
            problem = 'Could not create the Supabase client: ' + (e && e.message ? e.message : e);
        }
    }

    if (problem) {
        console.warn('[CarbonTrack] Supabase unavailable: ' + problem);
    }

    window.ctSupabase = client;
    window.ctSupabaseConfig = Object.freeze({
        isConfigured: client !== null,
        url: SUPABASE_URL,
        publishableKey: SUPABASE_PUBLISHABLE_KEY,
        rememberKey: REMEMBER_KEY,
        problem: problem
    });
})();
