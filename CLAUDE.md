# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## RULES

- The app folder (D:\Code2Carbon\code2carbon-app) is READ ONLY. Study it to understand how things work, but ALL changes go only in the website folder (Code2Carbon/carbontrack). Never edit, create or delete files in the app, and never change the database.

## What this is

CarbonTrack / Code2Carbon website: a static, no-build HTML/CSS/vanilla-JS site (`carbontrack/`) for calculating an institution's (college campus) carbon footprint and generating an ISO 14064-1 / GHG Protocol–style PDF report, plus one Supabase Edge Function (`supabase/functions/generate-insights`) that adds Gemini-written insights to that report. A separate Flutter mobile app lives outside this repo at `../code2carbon-app` (a sibling folder of this repo); the website is meant to share its Supabase project.

## Commands

There is no package.json, bundler, linter or test framework. Libraries (supabase-js v2, html2pdf.js) load from CDNs in `<script>` tags.

- Run locally: serve `carbontrack/` over HTTP, e.g. `npx serve carbontrack` or `python -m http.server -d carbontrack 8000`, then open `index.html` / `calculator.html`. Deployed with Vercel (`carbontrack/.vercel` is git-ignored).
- Syntax-check a script: `node --check carbontrack/<file>.js`
- Report "test": open `carbontrack/test_runner.html` in a browser. It fills fixed calculator inputs, builds the report with the deterministic (non-AI) insights, paginates it, and sets `document.title` to `READY_FOR_PRINT` when done (used for headless printing). Check the console for the page count.
- Edge Function (see `supabase/README.md`): `supabase functions deploy generate-insights --no-verify-jwt`; the Gemini key is a Supabase secret, `GEMINI_API_KEY`, never in client code.

## Architecture

Pages and their scripts (order matters; scripts share state only via DOM and `window` globals):
- `index.html` → `script.js` (landing page UI: navbar, sections, demo login form, toasts) + `chatbot.js` (self-injecting "EcoBot" with hard-coded Q&A, history in `localStorage`).
- `calculator.html` → `script.js`, supabase-js, html2pdf, `calculator.js`, `report-generator.js`, `chatbot.js`.

`calculator.js` (one big `DOMContentLoaded` closure): dynamic input rows per category (vehicles, grid/other energy, DG sets, LPG, paper, waste, trees, solar), emission-factor constants at the top, `calculateAll()` / `calculateSummary()` / `calculateFinalFootprint()` for totals, CSV export, and an insert into the Supabase table `emissions_submissions`.

`report-generator.js` (IIFE, exports functions on `window`): `buildReportDataModel()` re-reads the calculator's DOM inputs (by element id / row class) and is the authoritative source of numbers → `fetchAIInsights()` POSTs `{assessment: model}` to `<SUPABASE_URL>/functions/v1/generate-insights` with a 6.5 s timeout and falls back to `generateDeterministicInsights()` (the report labels which one was used) → `buildAccreditedReportHTML()` (inline SVG charts) → `paginateReport()` (A4 pages, dynamic TOC/page numbers) → html2pdf for download. AI text never changes the calculated figures.

Because the report reads the calculator's DOM directly, renaming calculator input ids or row classes breaks the report and `test_runner.html` silently; keep them in sync.

Known loose wiring: `calculator.js` calls `window.processSubmissionAndGenerateReport` and `window.updateReportDashboardUI`, which nothing defines, and `report-generator.js` calls `window.showToast`, but `script.js`'s `showToast` is local to its closure. These are guarded no-ops today.

## Supabase projects (important)

- `fggmzmhznyruueiouhvz` is the project the website and the mobile app (`code2carbon-app/lib/core/constants/api_constants.dart`) both use. `carbontrack/supabase-client.js` is the ONLY place holding its URL and publishable key; it creates one client as `window.ctSupabase` plus `window.ctSupabaseConfig` (`url`, `publishableKey`). Pages must load the pinned supabase-js CDN build, then `supabase-client.js`, before any other script. Never create a second client.
- As of 2026-12-20 the project has email/password auth on and Google off, but no `emissions_submissions` table and no `generate-insights` function. The calculator shows a friendly "online saving is not set up yet" toast, and the report falls back to the built-in insights.
- `ifwnhzjfwluqjhsfykbw` is the OLD, discarded project (domain no longer resolves); only `supabase/README.md` still mentions it.
- Only use publishable/anon keys (`sb_publishable_…`) in website code. Don't change the mobile app or the Supabase database, auth settings or RLS policies from this repo without explicit approval.

## How the app works

Studied 2026-12-27 from `../code2carbon-app` (Flutter; code in `lib/features/*`, schema in `supabase/migrations/*.sql`). Read-only reference for the website.

- **Access:** every table has RLS on and is granted only to `authenticated` (nothing to `anon`). Logged out, the website gets `42501 permission denied` on every table; data is visible only to a signed-in user who is an active member of that institution.
- **Login:** `auth.signUp` (stores `full_name` in user metadata; trigger `handle_new_user` creates the `profiles` row), `signInWithPassword`, `signOut`. Email confirmation is required (no session after sign-up until the email link is clicked). Password reset: `resetPasswordForEmail` (web passes its own origin as `redirectTo`); the phone app instead verifies the 6-digit code from the email with `verifyOTP(type: recovery)`, then `updateUser({password})`. Minimum password length is 6.
- **Linking to a campus:** a user with no active `institution_members` row sees onboarding with two choices: (1) create a campus with RPC `create_institution_with_period` (creates `institutions` + owner membership + first `reporting_periods` row), or (2) join with an invite token via RPC `accept_institution_invitation(p_token)`. Owners/admins create invites with RPC `create_staff_invitation`; the raw token is shown once and copied and shared by hand (no email is sent). `get_my_pending_invitations` lists invites for the signed-in email. Roles: owner, admin, editor, viewer; per-module overrides are in `institution_member_permissions`.
- **Campus and period choice:** loads the user's active memberships (`institution_members` joined to `institutions`), restores the last-used institution and period saved on the device, otherwise picks the first. Periods come from `reporting_periods` (`draft`/`active`/`closed`, no overlaps).
- **Data entry:** one table per category, each row tied to `institution_id` + `reporting_period_id`: `vehicle_activities`, `energy_activities`, `generator_activities`, `lpg_activities`, `paper_activities`, `solar_activities`, `tree_activities`, `waste_activities`. There is no water table.
- **Totals:** RPC `recompute_calculation_snapshot(p_institution_id, p_reporting_period_id, p_include_student_baseline)` sums the activity tables on the server and upserts one `calculation_snapshots` row per institution + period: scope1/2/3, gross/offsets/net, per category (`vehicle_kg`, `energy_kg`, `generator_kg`, `lpg_kg`, `paper_kg`, `solar_offset_kg`, `tree_sink_kg`, `waste_offset_kg`), `per_capita_kg`, `per_sqm_kg`, `breakdown_json`, `monthly_series_json`. The app calls it automatically after edits (not for viewers or closed periods).
- **Dashboard:** reads `calculation_snapshots` for the institution (all periods). Shows gross/net/offsets, Scope 1/2/3 KPI cards with % change vs the previous period, a scope donut, a monthly trend line (`monthly_series_json`), "Emission Hotspots" (energy, vehicles, generators, LPG, paper, sorted), per-capita and per-m² intensity, and a letter "ESG grade" computed in the app. The app prefers its own live calculation from the activity rows and falls back to the saved snapshot while loading.
- **Planner:** what-if only, saves nothing. Baseline = current net tCO₂e. Five fixed initiatives with hard-coded CapEx and payback (solar 45,000/5 y, EV 60,000/6 y, LED 15,000/3.5 y, waste 8,000/2 y, paperless 3,000/1 y). Savings are fixed shares of the snapshot: solar 30% and LED 15% of energy, EV 80% of vehicles, waste 10% of paper + 5% of LPG, paperless 90% of paper. Shows reduction, %, total CapEx, average payback, and a 10-year BAU vs reduced chart (2026–2036, savings phased in 20% per year).
- **Report:** recomputes and saves the snapshot (or uses the saved one if the period is closed), then builds a PDF on the device with the Dart `pdf`/`printing` packages. Sections: cover/executive statement (logo, institution profile, factor and calc version, hero stats, intensity metrics, scope table), then 1 Gross emission sources, 2 Offsets & sinks, 3 Monthly timeline, 4A–4F per-category activity ledgers. It uploads the PDF to the private Storage bucket `reports` (`<institution_id>/...`) and inserts a versioned `institution_reports` row (`draft` or `finalized`; finalized rows can't change). It does NOT call `generate-insights` or any AI (the constant in `api_constants.dart` is unused).
- **Emission factors:** the `emission_factors` table (66 rows, v1.0.0, readable by signed-in users; same values as the website's `calculator.js`, e.g. grid 0.792 kg/kWh, diesel 2.684 kg/L, LPG 2.988 kg/kg, paper 3.591 kg/kg, plus tree species and waste materials). The server RPC uses these (with built-in fallbacks); the app's live numbers use the copy in `lib/core/constants/emission_factors.dart`.

## My tasks

Work ONE step at a time. After each step: stop, explain how to test it, and wait for the user before starting the next.

1. Point the website to the new Supabase project
2. Real email/password login with logout
3. Password reset page
4. Show logged-in state; require login for the report and dashboard
5. Report in my format
6. Live Dashboard from real data
7. Live Planner from real data
