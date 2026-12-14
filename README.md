# Aviator Analyzer

A mobile-friendly, private dashboard for recording historical Aviator round results, reviewing descriptive statistics, and replaying hypothetical virtual strategies. The app does not predict future rounds, place bets, or connect to a betting site.

## Stack

- Next.js, React, and TypeScript
- Supabase Auth and Postgres
- `read-excel-file` and `fflate` for browser-based Excel import and export
- Vercel for hosting

## Run locally

1. Install Node.js 20.9 or newer.
2. Install project dependencies:

   ```powershell
   npm install
   ```

3. Create `.env.local` from `.env.example` and set your Supabase project URL and publishable/anon key:

   ```powershell
   Copy-Item .env.example .env.local
   ```

4. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql).
5. In Supabase Authentication, enable email/password sign-in, disable public sign-ups, and create the administrator account(s) directly.
6. Start the development server:

   ```powershell
   npm run dev
   ```

Open http://localhost:3000.

## Deploy to Vercel

1. Push this repository to a Git provider connected to your Vercel account.
2. Import the repository in Vercel. Keep the Root Directory as `./` and use the detected Next.js framework settings.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under the Vercel project's Environment Variables for Production (and Preview/Development if needed).
4. Deploy. The application uses the Supabase database directly, so no local disk or SQLite persistence is required.
5. In Supabase Authentication, add the deployed Vercel URL to the allowed redirect/site URL configuration. Keep public sign-ups disabled.

The Supabase anon/publishable key is intended for browser use and is protected by the row-level security policies in `supabase/schema.sql`. Never add a service-role key to a `NEXT_PUBLIC_*` variable or commit credentials. The SQL policies allow authenticated users to access the same single-owner dataset; only add accounts you trust.

## Checks

```powershell
npm run typecheck
npm run lint
npm run build
```

Round timestamps are entered in the selected timezone and stored in UTC. Excel import accepts `.xlsx` files up to 5 MB with a `Rounds` sheet and `start_time` / `multiplier` columns. Possible duplicates are skipped unless explicitly enabled after review. Imports are recorded in `import_batches`; rejected-row details can be downloaded as CSV.

See [`projectsetup.txt`](./projectsetup.txt) for the full requirements and phase checklist.
