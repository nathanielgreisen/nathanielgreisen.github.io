# Finals

Run `npm ci` at the repository root. Use `npm run dev:finals` for development and `npm run build:finals` to build the static site into `finals/dist`. Cloudflare Workers serves that directory at `finals.greisen.dev`.

The app uses the dedicated Finals Supabase project. The browser configuration in `src/backend.js` contains the public project URL and publishable key. Apply `supabase/progress.sql`, `supabase/choice-order.sql`, `supabase/question-order.sql`, and `supabase/study-modes.sql` in that order to a fresh database. The study modes build requires the last migration before deployment. For a separate backend, override the URL and publishable key with `VITE_FINALS_SUPABASE_URL` and `VITE_FINALS_SUPABASE_PUBLISHABLE_KEY` and update the deployed `connect-src` policy to match.

Apply `supabase/statistics.sql` before deploying the statistics dashboard and `supabase/notes.sql` before deploying the notepad. Apply `supabase/community-statistics.sql` after `supabase/statistics.sql` to enable anonymous total statistics and leaderboards. Totals use recorded activity and saved practice progress. Mock drafts stay in memory and only submitted mocks are saved.

The course configuration is in `src/courses.js` and question banks are in `src/banks/`. Keep question IDs and source choice ordering stable within a bank version. Increment the version when replacing a bank. Use `[[A]]` through `[[D]]` in explanations that refer to the original answer choices so those references follow the shuffled labels.

Extreme Challenge attempts use a bank version 1000 higher than the corresponding official bank. Apply the current `supabase/community-statistics.sql` before deploying Extreme Challenge so totals include both kinds of practice progress. To regenerate the challenge diagrams, run `node finals/scripts/render-extreme-diagrams.mjs` with ImageMagick installed. Optionally pass a serif font path.
