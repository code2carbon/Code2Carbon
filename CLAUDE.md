# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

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

## My tasks

Work ONE step at a time. After each step: stop, explain how to test it, and wait for the user before starting the next.

1. Point the website to the new Supabase project
2. Real email/password login with logout
3. Password reset page
4. Show logged-in state; require login for the report and dashboard
5. Report in my format
6. Live Dashboard from real data
7. Live Planner from real data
