# Splitly

A mobile-first expense-sharing application inspired by Splitwise.

## Development mode

This workspace runs in demo mode without Supabase credentials. Demo expenses, groups,
settlements, and balance calculations persist in browser local storage.

```powershell
npm install
npm run dev
```

Open the URL printed by Vite, usually `http://localhost:5173`.

## Supabase setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `supabase/schema.sql` in the Supabase SQL editor.
5. Configure Google Auth and redirect URLs in Supabase Authentication if needed.

Never place the Supabase service-role key in frontend environment variables or source code.
