# Finals

Run `npm ci` at the repository root. Use `npm run dev:finals` for development and `npm run build:finals` to build the static site into `finals/dist`. Cloudflare Workers serves that directory at `finals.greisen.dev`.

The app uses the dedicated Finals Supabase project. The browser configuration in `src/backend.js` contains the public project URL and publishable key. The schema and row-level security policies are in `supabase/progress.sql`. For a separate backend, override the URL and publishable key with `VITE_FINALS_SUPABASE_URL` and `VITE_FINALS_SUPABASE_PUBLISHABLE_KEY` and update the deployed `connect-src` policy to match.

The sample questions are in `src/courses.js`. Keep question IDs and answer ordering stable within a bank version. Increment the version when replacing a bank so answers from the sample quiz do not count toward the replacement.
