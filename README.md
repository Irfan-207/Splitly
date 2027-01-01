# Splitly

A mobile-first expense-sharing application using Supabase PostgreSQL for user data.
Language and theme preferences are stored in browser `localStorage`.

## Features

- Groups, friends, invitations and group chat
- Equal, exact and percentage splits in integer paisa
- Settlements that the receiver confirms
- Monthly PDF statements, English and Bangla interface

## Security

Row-level security limits data to the people involved. For example, only the receiver
of a payment can confirm it. Database tests are in `supabase/tests/security.test.sql`
(run with `supabase test db`).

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
account data. Profiles, groups, memberships, expenses and their participant shares,
friendships, invitations, settlements, group messages, and notifications are loaded
from and saved to PostgreSQL. Existing browser demo records are not automatically
imported into a Supabase account.

## Tests

```powershell
npm test
npm run lint
npm run build
npm run format
```

Monthly statement PDFs embed the OFL-licensed Noto Sans Bengali font. The current PDF
text renderer does not reliably shape Bengali conjuncts, so PDF content uses English
and `BDT`; the application interface remains localized.

## End-to-end test

Point `.env.local` at a test Supabase project, create a user with one group, then:

```powershell
npx playwright install chromium
$env:E2E_EMAIL="test@example.com"
$env:E2E_PASSWORD="your-test-password"
npm run test:e2e
```

## Source structure

- `src/pages/` defines the React Router page routes.
- `src/components/` contains shared UI, charts, and the application shell.
- `src/features/` contains page content and feature-specific sheets.
- `src/hooks/` contains authentication, lifecycle, modal-focus, and date hooks.
- `src/lib/` contains financial balances and PDF export helpers.
- `src/services/` contains Supabase access and browser preference storage.
- `src/store/appStore.ts` holds transient shared state and hydrated database records.
- `src/utils/` contains financial calculations and display formatting.
- `src/types/` contains shared domain types.
