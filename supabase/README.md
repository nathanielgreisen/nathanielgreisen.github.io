# Pixel War backend

Pixel War now uses one Supabase project for authentication, saved pixels, placement history, cooldowns, moderator permissions, and live updates. The React frontend stays on GitHub Pages, alongside the portfolio and the existing MIDTERM link.

- [Supabase dashboard](https://supabase.com/dashboard/project/yyuevlfjpujbfmxvwjcz)
- [Published frontend](https://greisen.dev/CSCI3210/MIDTERM/)
- Frontend source: `CSCI3210/MIDTERM/pixel-war/frontend/`
- Database source: `supabase/migrations/202612080001_pixel_war.sql`

## Run the frontend

Use Node.js 24 or newer. In a terminal at the repository root:

```sh
cd CSCI3210/MIDTERM/pixel-war/frontend
npm ci
npm run dev
```

Open the local URL printed by Vite, normally `http://127.0.0.1:5173/`. This connects to the same hosted Supabase database as the published app: placements made locally affect the shared board. No Python server, Docker, Redis, or Render service is needed.

The public project URL and publishable key are already set in `src/deployment.ts`. They identify the project; they do not grant administrator access. To use a different Supabase project, copy `.env.example` to `.env.local` and replace `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Restart Vite after changing these values.

Never put a Supabase secret key, service-role key, database password, or personal access token in frontend code or any `VITE_` variable. Those values are unnecessary for this app.

## Accounts

Select **Register** in the existing account form, then enter an email address, a unique username, and a password of at least eight characters. Sign in with email and password afterward. Usernames remain visible on the board, history, and leaderboard; email addresses are not exposed by the game API.

Email confirmation is disabled for this class demo, with the project owner's approval. Password authentication remains enabled. Public signup therefore works without configuring a separate email provider. Before enabling email confirmation later, configure custom SMTP: Supabase's default mail service is limited to organization members. [Supabase SMTP documentation](https://supabase.com/docs/guides/auth/auth-smtp)

Old Django accounts and passwords have not been imported. Register a new account in Supabase. Existing browser tokens from the Django version are not accepted by the new backend.

## Administrator and moderator access

New registrations always have ordinary user permissions. Client-provided metadata cannot create an administrator. As the project owner, use Supabase's **SQL Editor** to grant a role to an existing, verified account you recognize. Replace the example email before running:

```sql
update pixel_war_private.members m
set is_admin = true
from auth.users u
where m.id = u.id and lower(u.email) = lower('YOUR_ACCOUNT_EMAIL');
```

Administrators have no placement cooldown and can rename the canvas. To grant only rename permission, use `set can_rename = true` instead. To remove a role, set its corresponding flag to `false`. Sign out and sign back in after changing permissions so the frontend reloads its account state.

Private role flags live outside the public API schema. Users cannot grant themselves a role through signup metadata, profile edits, or direct table writes. Supabase's dashboard replaces Django's `/admin/` page for project administration.

## Database setup and future changes

The initial migration has been applied to the linked project. **Do not run it again there**: it creates tables and functions and is intended to run once on an empty project.

For a new empty Supabase project:

1. Open **SQL Editor** and run the complete initial migration, including `begin;` and `commit;`.
2. In **Authentication → Sign In / Providers**, enable email/password signup. Decide whether to use email confirmation with custom SMTP or immediate registration for a demo.
3. In **Authentication → URL Configuration**, set Site URL to the published frontend URL and allow that exact URL as a redirect. For this repository, use `https://greisen.dev/CSCI3210/MIDTERM/`. The current project also allows the GitHub Pages hostname and both localhost/127.0.0.1 development URLs on port 5173.
4. Update the two public frontend configuration values and rebuild the app.
5. Register an account through the app, then grant administrator access explicitly if needed.

For later schema changes, add another dated migration file and apply it through SQL Editor. Keep those files in Git so the hosted database changes remain reviewable alongside the app changes. Files applied manually through SQL Editor are not automatically recorded by Supabase CLI migration tracking; reconcile that history before adopting CLI deployment.

The browser calls these database functions:

| Function | Access | Purpose |
| --- | --- | --- |
| `pixel_war_canvas` | Public | Board dimensions, title, cooldown, current user's rename permission |
| `pixel_war_snapshot` | Public | Consistent board pixels and version |
| `pixel_war_history` | Public | Latest 50 placements |
| `pixel_war_leaderboard` | Public | Top 10 usernames and total placement counts |
| `pixel_war_identity` | Signed in | Username and remaining cooldown |
| `pixel_war_place` | Signed in | Validate and save one placement |
| `pixel_war_rename` | Administrator/moderator | Rename the canvas |

Row Level Security is enabled on every application table. Browsers cannot write the tables directly. The placement function locks the board and member rows, checks authentication, coordinates, palette color, and cooldown, then updates the pixel, version, audit log, and next placement time in one transaction. Admin cooldown bypass is checked on the server.

Realtime publishes inserts from `pixel_war_placements`. These events contain public usernames and pixel information. Private member information and email addresses are not published. The frontend subscribes before refreshing its snapshot, ignores duplicate versions, and reloads when it sees a gap or reconnects. Its existing periodic snapshot refresh also remains available.

## Build and publish

From the frontend directory:

```sh
npm run lint
npm run build
```

The production build uses `/CSCI3210/MIDTERM/` as its base path. The portfolio's existing MIDTERM project link points there. At the repository root, build the portfolio with `npm run build`, then assemble both sites with `python3 scripts/build_pages.py`.

The GitHub Actions workflow uses the checked-in public Supabase defaults. Optional repository **variables** named `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` override them. Delete the old `VITE_BACKEND_URL` variable when convenient; the build no longer reads it.

Publishing still follows the repository's existing manual workflow: **Actions → Verify portfolio prototype → Run workflow → Publish the verified site to GitHub Pages**. Local code changes do not update the published frontend until they are committed, pushed, and published. This migration task does not make commits or publish the repository.

## Render migration and old data

Render's PostgreSQL database had already expired when this migration began. Render displayed a suspended database with a paid upgrade required to recover access. Its board, history, and accounts could not be exported through the available free connection. The Supabase board therefore starts empty; this is a backend replacement, not a successful import of old saved data.

The old Django server, Redis Docker setup, and Render Blueprint have been removed from the working codebase. Their previously committed versions remain available in Git history. The Render `pixel-war-api` web service is suspended. The database and cache were left intact. If the old data matters, inspect Render's recovery deadline before it is automatically removed; this migration has not purchased an upgrade.

## Verification checklist

`supabase/verify.sql` can be run in Supabase SQL Editor after the migration. It checks real database permissions, validation, regular-user cooldowns, administrator bypass, audit entries, and the Realtime publication. Its fixtures and changes are inside a transaction that ends with `rollback;`, so they do not remain on the shared board. PostgreSQL identity sequences may still advance during a rolled-back test; gaps in history IDs are normal.

1. Open the app without signing in. Confirm the board, top 10 leaderboard, history, and empty-pixel counter load.
2. Register, sign out, and sign back in with email and password.
3. Place a colored pixel. It should survive a page reload, appear in history, and increase the user's leaderboard count.
4. Attempt another placement immediately as an ordinary user. Both the UI and database should enforce the cooldown.
5. Open a second browser window. A placement from the first should arrive live in the second.
6. Place white over a colored pixel after the cooldown. The empty-pixel counter should increase by one.
7. Download the PNG and confirm it contains the current canvas without the CSS grid overlay.
8. Grant your own account administrator access, sign in again, and confirm repeated placements have no delay and the rename form is available.

Supabase Free projects can be paused for inactivity and have usage limits. Check the dashboard before a class demonstration and keep an export of important data; free hosting does not mean permanent availability. [Supabase production checklist](https://supabase.com/docs/guides/deployment/going-into-prod)
