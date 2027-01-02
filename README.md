<div align="center">

<h1>Splitly</h1>

<p><strong>Shared expenses, clear balances, fewer awkward reminders.</strong></p>

<p>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB" alt="React 19" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-20232A?logo=typescript&logoColor=3178C6" alt="TypeScript" /></a>
  <a href="https://vite.dev/"><img src="https://img.shields.io/badge/Vite-20232A?logo=vite&logoColor=646CFF" alt="Vite" /></a>
  <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-20232A?logo=supabase&logoColor=3FCF8E" alt="Supabase" /></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-20232A?logo=postgresql&logoColor=4169E1" alt="PostgreSQL" /></a>
</p>

</div>

---

Splitly is a mobile-first expense-sharing app for friends, households, and travel
groups. Record a shared expense once, choose how it is divided, and let Splitly
track who owes whom. It replaces scattered notes and manual calculations with a
shared, reviewable record of expenses and payments.

The app is built with React, TypeScript, and Supabase. Its interface is available
in English and Bangla, and financial amounts are calculated in integer paisa.

> **Project status:** Splitly is an actively developed application. A hosted
> Supabase project and its provider settings must be configured by each
> deployment; this repository does not include production credentials.

## Table of contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture and data](#architecture-and-data)
- [Getting started](#getting-started)
- [Android app and APK distribution](#android-app-and-apk-distribution)
- [Environment variables](#environment-variables)
- [Database workflow](#database-workflow)
- [Testing and quality checks](#testing-and-quality-checks)
- [Project structure](#project-structure)
- [Roadmap ideas](#roadmap-ideas)
- [Contributing](#contributing)

## Screenshots

The screenshots below show the running application with fictional sample data.

<table>
  <tr>
    <th>Dashboard</th>
    <th>Group details</th>
  </tr>
  <tr>
    <td width="50%"><img src="./screenshots/dashboard.png" alt="Splitly dashboard with balance, monthly spending, chart, and recent expenses" width="100%" /></td>
    <td width="50%"><img src="./screenshots/group-details.png" alt="Splitly group details with members, balances, pending settlement, and expense list" width="100%" /></td>
  </tr>
  <tr>
    <th>Expense management</th>
    <th>Settlement management</th>
  </tr>
  <tr>
    <td width="50%"><img src="./screenshots/expense-management.png" alt="Splitly expense editor with split options and share preview" width="100%" /></td>
    <td width="50%"><img src="./screenshots/settlement-management.png" alt="Splitly group settlement view with a pending payment awaiting receiver confirmation" width="100%" /></td>
  </tr>
</table>

---

## Features

| Area                         | Features                                                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Accounts and profiles**    | Email/password sign-up, sign-in, password reset and recovery; configurable Google sign-in; profile names, unique usernames, and photos; English and Bangla interface; browser-stored language and theme preferences. |
| **Groups and collaboration** | Create and edit groups, invite friends, and manage memberships; group chat; delete only when balances are settled and no settlements are pending (associated records are removed).                                   |
| **Expenses and balances**    | Create, edit, and delete expenses (with delete undo); equal, exact, and percentage splits; balances and simplified payment suggestions; integer-paisa calculations; stale-edit protection using database versions.   |
| **Settlements**              | Record partial or full payments; pending payments remain visible and reserved from duplicate suggestions; receiver confirmation and payer cancellation; database validation of direction and amount.                 |
| **Dashboard and reports**    | Balances, monthly spending summaries, category totals, charts, and shareable monthly statement PDFs.                                                                                                                 |
| **Notifications**            | In-app group invitation and monthly statement alerts.                                                                                                                                                                |

> **PDF note:** The current PDF text renderer does not reliably shape Bangla
> conjuncts. Statement PDFs use English text and `BDT`; the application interface
> itself supports Bangla.

---

## Technology stack

| Area                 | Technologies                                                 |
| -------------------- | ------------------------------------------------------------ |
| Frontend             | React 19, TypeScript, Vite, Capacitor for Android            |
| Backend and database | Supabase, PostgreSQL, Supabase Storage                       |
| Authentication       | Supabase Auth (email/password; Google OAuth is configurable) |
| Shared state         | Zustand                                                      |
| UI and visualization | Framer Motion, Lucide React, Recharts, custom CSS            |
| Reports              | jsPDF                                                        |
| Testing              | Vitest, Playwright, pgTAP through the Supabase CLI           |
| Code quality         | TypeScript project build, Oxlint                             |

## Architecture and data

The React application calls Supabase through the Supabase JavaScript client.
Supabase Auth provides user sessions; PostgreSQL stores profiles, groups,
memberships, expenses, shares, settlements, invitations, messages, and
notifications. Profile images are uploaded to Supabase Storage.

PostgreSQL Row Level Security (RLS) policies scope table access to authenticated
users and their relationships. Sensitive financial operations use database
functions called through Supabase RPCs, so authorization and financial
validation are enforced at the database boundary as well as in the interface.

Expense amounts and participant shares are stored as integer paisa. Database
functions validate expense split data; settlement writes check the outstanding
balance, reserve pending amounts, and use group-level locking to coordinate
financial operations. Expense edits compare `updated_at` under a row lock.
Group deletion checks for pending settlements and nonzero balances before
cascading removal.

Zustand holds the active application data and UI state. The app refreshes
Supabase data periodically and when the page regains focus; it does not depend on
Realtime for general data synchronization. Theme and language preferences are
stored locally in the browser.

## Getting started

### Prerequisites

- Node.js 22 and npm.
- Node.js 24 or newer to run the Capacitor 9 CLI (`npm run cap:sync`).
- Docker, running locally, for the Supabase local stack.
- Supabase CLI.

### Clone and install

```powershell
git clone https://github.com/Irfan-207/Splitly.git
Set-Location Splitly
npm ci
```

### Start local Supabase

Start the local services and apply the checked-in migrations to the local
database:

```powershell
supabase start
supabase db reset
```

`supabase db reset` recreates the **local** database and applies migrations in
timestamp order. It is destructive to local database contents; do not use it to
reset a hosted project.

Copy the local API URL and anon/publishable key reported by `supabase status`
for the next step. Do not use the local service-role key in the frontend.

### Configure the application

```powershell
Copy-Item .env.example .env.local
```

Set the two variables in `.env.local` using values from the local Supabase CLI:

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=your-local-anon-or-publishable-key
```

For a hosted Supabase project, use that project's URL and anon/publishable key
instead. Developers connecting to a hosted project must provide their own
credentials and configure Auth redirect URLs and any OAuth provider in the
Supabase dashboard. Never put a service-role key in a `VITE_` variable or
frontend code.

### Run Vite

```powershell
npm run dev
```

Open the URL Vite prints, normally <http://localhost:5173>. Local Supabase
Studio is normally available at <http://127.0.0.1:54323>. Stop the local stack
when finished:

```powershell
supabase stop
```

## Android app and APK distribution

The Android app wraps the same Vite/React application; it does not use a
separate frontend. Capacitor sync builds the web app and copies `dist/` into the
Android project:

```powershell
npm run cap:sync
```

No Android Studio or Android SDK is needed on a developer's computer. The
`Android APK` GitHub Actions workflow installs Java 21 and Android SDK 37 on a
hosted Ubuntu runner, builds a debug APK, and uploads it as the
`splitly-android-debug` artifact. It runs on pull requests to `main`, pushes to
`main` and `feature/android-apk`, or when manually dispatched. The debug APK
is at `android/app/build/outputs/apk/debug/app-debug.apk` in the workflow
workspace.

To publish an installable signed APK, configure repository Actions secrets and
push a `v*` tag. The `Android Release` workflow builds the release APK and
creates a GitHub Release with the asset named `Splitly.apk`. The website checks
the latest public GitHub Release and only shows its circular download button
when that APK asset exists. The asset is hosted on GitHub Releases rather than
in the Vercel deployment. New releases replace the target automatically as
long as the asset remains named `Splitly.apk`. To use another GitHub repository,
set `VITE_ANDROID_RELEASE_API_URL` in Vercel's project environment and redeploy.

Set the repository Actions variables `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` to the same public client configuration used by the
website. These values are included in the web bundle and are not secrets; never
use a Supabase service-role key. The workflows fail clearly when either variable
is missing rather than producing an APK without a working Supabase client.

Create a release keystore on a trusted machine with a standalone JDK (Android
Studio and the Android SDK are not needed):

```powershell
keytool -genkeypair -v -keystore splitly-release.jks -alias splitly -keyalg RSA -keysize 2048 -validity 10000
```

Keep the keystore and passwords backed up securely. Convert the keystore to
Base64 on Windows:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("splitly-release.jks"))
```

Add these repository Actions secrets under **Settings → Secrets and variables
→ Actions**: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. Never commit the keystore or
paste the secret values into source code or issues. The release workflow fails
before building if a required signing secret is missing.

After adding the secrets and public Actions variables, publish a version tag to
start a signed release build:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

For Google sign-in and password-recovery callbacks in the Android app, add
`com.splitly.app://auth/callback` to the Supabase Auth redirect URL allowlist.
The existing Google provider configuration and Supabase OAuth callback remain
unchanged.

## Environment variables

| Variable                           | Required for               | Purpose                               | Example placeholder                     |
| ---------------------------------- | -------------------------- | ------------------------------------- | --------------------------------------- |
| `VITE_SUPABASE_URL`                | App runtime                | Supabase project API URL              | `http://127.0.0.1:54321`                |
| `VITE_SUPABASE_ANON_KEY`           | App runtime                | Public anon/publishable client key    | `your-supabase-anon-or-publishable-key` |
| `VITE_ANDROID_RELEASE_API_URL`     | Website build              | Public GitHub API endpoint for the latest APK release | `https://api.github.com/repos/Irfan-207/Splitly/releases/latest` |
| `E2E_EMAIL`                        | Playwright E2E             | Test payer/account email              | `test-user@example.invalid`             |
| `E2E_PASSWORD`                     | Playwright E2E             | Password for the test account         | `your-test-only-password`               |
| `E2E_SETTLEMENT_RECEIVER_EMAIL`    | Settlement concurrency E2E | Second local test account email       | `test-receiver@example.invalid`         |
| `E2E_SETTLEMENT_RECEIVER_PASSWORD` | Settlement concurrency E2E | Password for the second account       | `your-test-only-password`               |
| `E2E_SUPABASE_TEST_ONLY`           | Settlement concurrency E2E | Explicit opt-in guard; must be `true` | `true`                                  |

The first three variables are public frontend build/runtime configuration; the
Android workflows take the first two from repository Actions variables. E2E
values are read by Playwright from the process environment; setting them in
`.env.local` alone does not automatically export them to the Playwright
process. Use dedicated, disposable test accounts and a local test database for
browser tests.

## Database workflow

The Supabase configuration is in [`supabase/config.jsonc`](./supabase/config.jsonc).
Migrations are enabled and stored in `supabase/migrations/`; the ordered set
starts with a baseline schema and adds settlement validation, settlement
confirmation hardening, stale-expense write protection, and settled-only group
deletion. [`supabase/schema.sql`](./supabase/schema.sql) is the consolidated
schema reference.

Common local database commands:

```powershell
supabase start
supabase db reset
supabase test db
supabase stop
```

`supabase test db` runs the SQL/pgTAP tests in `supabase/tests/` against the
local database. `supabase db reset` applies migrations first, so it is the
appropriate reset before running the database tests on a fresh local stack.

For an intentionally linked remote project, `supabase db push` applies pending
migrations to that linked project. Review every migration and take appropriate
backups before using it; do not run it against production as part of local
development.

## Testing and quality checks

```powershell
npm test
npm run lint
npm run build
```

The package scripts run Vitest, Oxlint, and the TypeScript-plus-Vite production
build, respectively. `npm run format` formats configured source and test files;
it does not format `README.md`.

Playwright browser tests are configured in [`playwright.config.ts`](./playwright.config.ts):

```powershell
npx playwright install chromium
npm run test:e2e
```

E2E tests require credentials for a test Supabase instance. The expense flow
expects an account with an existing group. The settlement concurrency test is
restricted to a local Supabase instance, requires two test users, and requires
`E2E_SUPABASE_TEST_ONLY=true`. It creates or verifies the accepted-friendship
prerequisite and uses protected cleanup RPCs for its test data.

GitHub Actions runs lint, unit tests, the production build, and the local
Supabase pgTAP database tests on pushes and pull requests to `main`. A separate
Android workflow builds the APK on cloud runners; see
[Android app and APK distribution](#android-app-and-apk-distribution).

## Project structure

```text
.
├── android/                     # Capacitor Android project and Gradle wrapper
├── assets/                      # Source image for generated Android icon/splash assets
├── e2e/                         # Playwright browser tests
├── public/                      # Static public assets
├── src/
│   ├── components/              # Shared layout, common UI, charts
│   ├── features/                # Auth, dashboard, groups, expenses, reports, etc.
│   ├── hooks/                   # Auth, lifecycle, modal, and date hooks
│   ├── lib/                     # Balances and PDF helpers
│   ├── pages/                   # React Router routes
│   ├── services/                # Supabase access and browser storage
│   ├── store/                   # Zustand application store
│   ├── types/                   # Shared domain types
│   └── utils/                   # Financial calculations and formatting
├── supabase/
│   ├── migrations/              # Ordered database migrations
│   ├── tests/                   # pgTAP database tests
│   ├── config.jsonc             # Local Supabase configuration
│   └── schema.sql               # Consolidated schema reference
├── tests/                       # Vitest unit tests
├── .github/workflows/           # Web/database CI and Android build/release workflows
├── .env.example                 # Frontend environment variable names
├── capacitor.config.ts          # Capacitor app identity and native plugin config
├── package.json                 # Scripts and dependencies
└── vite.config.ts               # Vite configuration
```

## Roadmap ideas

These are possible areas for future work, not committed delivery dates:

- Improve onboarding and local development setup for first-time contributors.
- Expand regression coverage around data synchronization and financial edge
  cases.
- Improve statement PDF rendering for Bangla text.
- Explore more targeted data refreshes as usage and dataset sizes grow.

## Contributing

Contributions and focused bug reports are welcome.

1. Open a [GitHub issue](https://github.com/Irfan-207/Splitly/issues) to report a
   reproducible bug or discuss a larger change before starting work.
2. Fork the repository and create a branch for your change.
3. Keep changes scoped, preserve existing workflows, and add tests for behavior
   changes.
4. Run `npm test`, `npm run lint`, and `npm run build` before opening a pull
   request.
5. For database changes, include a reviewable migration and relevant pgTAP
   coverage. Never apply a destructive migration to a shared or production
   database as part of a contribution.
