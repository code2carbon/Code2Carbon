/*
 * Demo mode is OFF: the website now runs on the Flutter app's Supabase project (lib/workspace.ts).
 *
 * The in-browser demo (sample institution, demo team, auto sign-in, no validation) only worked with
 * the old localStorage store, which was replaced. To get it back, restore lib/workspace.ts and this
 * file from git commit 963720f.
 */

export const DEMO_MODE = false;

/** Placeholder email the signup page falls back to; not used to sign anyone in. */
export const DEMO_ACCOUNT = { name: 'Demo User', email: 'demo@code2carbon.app' };
