# Splitly

A mobile-first expense-sharing application using Supabase Authentication and PostgreSQL.

## Supabase setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project API settings.
4. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor. On an existing project, the script upgrades the legacy tables and policies in place without dropping the app's tables.
5. In Supabase Authentication, configure email confirmation and the site/redirect URLs.
   Enable Google as an OAuth provider if Google sign-in is needed.

Only the project URL and publishable anon key belong in frontend configuration. Never
put a service-role key in a `VITE_` variable, source file, or browser bundle. The schema
enables row-level security and uses authenticated-user policies and RPCs for protected
operations.

## Run locally

```powershell
npm install
npm run dev
```

Open the URL printed by Vite, usually `http://localhost:5173`. Without both Supabase
environment values, the application displays the required setup instead of loading
demo or browser-stored account data.

Language and theme preferences are stored locally. Profiles, groups, memberships,
expenses and their participant shares, friendships, invitations, settlements, group
messages, and notifications are loaded from and saved to PostgreSQL. Existing browser
demo records are not automatically imported into a Supabase account.

## Tests

```powershell
npm test
npm run build
```

## Source structure

- `src/components/` contains shared UI and the application shell.
- `src/features/` contains route pages and feature-specific sheets.
- `src/services/` contains Supabase access and browser preference storage.
- `src/store/appStore.ts` holds transient shared state and hydrated database records.
- `src/utils/` contains financial calculations and display formatting.
- `src/types/` contains shared domain types.
