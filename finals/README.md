# Finals

Run `npm ci` at the repository root. Use `npm run dev:finals` for development and `npm run build:finals` to build the static site into `finals/dist`. Cloudflare Workers serves that directory at `finals.greisen.dev`.

The app uses the dedicated Finals Supabase project. The browser configuration in `src/backend.js` contains the public project URL and publishable key. The schema and row-level security policies are in `supabase/progress.sql`. Apply `supabase/choice-order.sql` and `supabase/question-order.sql` afterward to save the option order and question sequence with each engineering attempt. For a separate backend, override the URL and publishable key with `VITE_FINALS_SUPABASE_URL` and `VITE_FINALS_SUPABASE_PUBLISHABLE_KEY` and update the deployed `connect-src` policy to match.

The course configuration is in `src/courses.js` and the scanned engineering banks are in `src/banks/`. Keep question IDs and source choice ordering stable within a bank version. Increment the version when replacing a bank. Use `[[A]]` through `[[D]]` in explanations that refer to the original answer choices so those references follow the shuffled labels.
