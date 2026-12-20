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
                    detectSessionInUrl: true  // needed later for password-reset links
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
        problem: problem
    });
})();
