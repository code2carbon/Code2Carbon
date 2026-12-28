> **Demo mode is off.** The website now uses the Flutter app's Supabase database. The steps below
> describe the old in-browser demo (restore `lib/workspace.ts` and `demo/demo.ts` from commit `963720f`).

# Demo mode (UI checking only)

This folder holds everything used to click through the website before the database is connected.
It is not part of the real app.

## How to use it

1. Open the site. You start **signed out**: Home, About, Methodology, Features and a **Login** button.
2. Click **Login**, leave the fields empty (or type anything) and press **Sign In**.
   You are signed in as `demo@code2carbon.app`.
3. You land on **Institute Setup** with two tabs:
   - **Create Institution**: press the button with the form empty and the demo institution
     (`DEMO_INSTITUTION` in `demo.ts`) is created, or type your own values to see them used.
   - **Join with Invite**: accept the invitation from *Sunrise College of Engineering* (or press
     *Accept & Join* with an empty token) to join as an Editor.
4. After that, Calculator, Planner, Workspace and Team appear in the menu, and **My profile** in the
   account menu (top right). The Profile page (`/profile`) shows the account and institution; Owners
   and Admins get **Edit Profile**, which opens the dedicated edit page (`/profile/edit`). The Planner
   has its own page (`/planner`). Workspace shows reporting periods.
5. To see other roles, sign out and sign in with a demo staff email:
   `aarav@greenfield.example.edu` (Admin), `neha@greenfield.example.edu` (Editor),
   `rohan@greenfield.example.edu` (Viewer). Any password works.

Refreshing the page clears everything and starts again from step 1.

## Rules while demo mode is on

- No form validation anywhere (sign up, sign in, forgot password, institution form, invites, periods).
- Nothing is saved: data lives in memory until the page is refreshed.
- Role rules still apply (for example, Viewers cannot edit the institution), so the access
  behaviour can be checked.

## Turning it off

Set `DEMO_MODE = false` in `demo.ts`. Forms then validate like the Flutter app and data is kept in
the browser's localStorage. When Supabase is connected, delete this folder and the few `DEMO_MODE`
branches in `lib/workspace.ts`.
