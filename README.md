# Kas RT 31 / RW 06 — Surya Residence

Cash-book app for a single RT: monthly household dues, spending per cash book, arrears, and reports.

It replaces the manual use of the spreadsheet `LAPORAN IURAN BULANAN WARGA RT 31 RW 06 PERUM SURYA RESIDENCE 2026`. That same spreadsheet remains the database.

## Documents

| Document | Content |
| --- | --- |
| [docs/PRD.md](docs/PRD.md) | Product requirements, data model, release plan |
| [GLOSSARY.md](GLOSSARY.md) | Terms used in the code and the UI |
| [docs/adr/](docs/adr/) | Architecture decisions and their rationale |
| [docs/implementation-phase-1.md](docs/implementation-phase-1.md) | How phase 1 is built, run, and tested |
| [docs/backlog-phase-2.md](docs/backlog-phase-2.md) | Deliberately deferred work |
| [docs/setup-google-service-account.md](docs/setup-google-service-account.md) | How to create Google credentials for spreadsheet access |
| [docs/reference/source-sheet.xlsx](docs/reference/source-sheet.xlsx) | Source spreadsheet, reference for the tab schema and opening balances |
| [docs/templates/kk-import.csv](docs/templates/kk-import.csv) | Template for the `KK` tab (optional, you can also type directly in the sheet) |

These documents are written in English. The application interface stays in Indonesian (PRD §6); tab names, column headers, and role labels keep their Indonesian form.

## Stack

Next.js (App Router) + React + Tailwind + shadcn/ui + Google Sheets API, with Supabase Auth for accounts and roles.

**Business data is stored in Google Sheets**, not in Postgres (ADR 0014). Supabase stores only accounts and roles.

## Initial setup

### 1. Google Sheets

1. Create Google credentials — follow [docs/setup-google-service-account.md](docs/setup-google-service-account.md).
2. Fill in `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, and `GOOGLE_SPREADSHEET_ID` in `.env.local`.
3. Run `node scripts/check-sheets.mjs` to confirm the connection works.
4. Bootstrap the tabs:
   ```bash
   npm run bootstrap:sheets                         # dry run
   npm run bootstrap:sheets -- --apply              # create missing tabs/headers
   ```
   On the first run, also record when per-KK records begin (the go-live month,
   PRD §5.4). Without it the app treats "this month" as the start, so earlier
   months are never billed as arrears:
   ```bash
   npm run bootstrap:sheets -- --apply --recording-start=2026-07-01
   ```
   The value is stored once in `PENGATURAN` as `mulai_catat_per_kk` and is never
   overwritten by later runs.
   If the ledger tabs still contain the old array formula in the Saldo column, the
   bootstrap stops and asks you to migrate it first:
   ```bash
   npm run bootstrap:sheets -- --migrate-scan       # dry run, prints before/after
   npm run bootstrap:sheets -- --migrate-scan --apply
   ```
   The migration replaces the array formula with static Saldo values and writes
   nothing if the recomputed figures differ (unless `--force`; the command then
   exits non-zero). Blank rows keep their position, so no balance shifts. If a
   run is interrupted after clearing the column, the same command detects it and
   rebuilds the values. See
   [docs/implementation-phase-1.md](docs/implementation-phase-1.md).

### 2. Supabase

1. Create a Supabase project (the free tier is enough).
2. Run `supabase/migrations/0001_phase1_auth_and_lock.sql` in the SQL editor.
3. Fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
4. **Disable public sign-up.** Dashboard → Authentication → Sign In / Providers →
   Email → turn **off** "Allow new users to sign up". Accounts are created by the
   admin only.

   Verify it is off (with the anon key, from a Node shell):
   ```js
   const { error } = await supabase.auth.signUp({
     email: "probe@example.com",
     password: "x".repeat(24),
   });
   // expected: error.message includes "Signups not allowed"
   console.log(error?.message);
   ```
   Also delete any account that registered itself before sign-up was disabled:
   ```sql
   select id, email, created_at from auth.users order by created_at desc;
   ```
5. Create the two accounts manually (Authentication → Users), then set the
   treasurer's role by hand:
   ```sql
   update public.profiles set role = 'bendahara' where email = 'bendahara@…';
   ```
   New accounts always start as `ketua_rt`; the sign-up metadata is ignored, so a
   stranger holding the anon key cannot grant themselves write access.

   Audit the existing profiles once, because an account created before this
   migration could have been promoted by metadata:
   ```sql
   select id, email, role, created_at from public.profiles order by created_at;
   -- demote anything unexpected
   update public.profiles set role = 'ketua_rt'
    where role = 'bendahara' and email <> 'bendahara@…';
   ```

### 3. Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run test
npm run build
```

`ALLOW_IN_MEMORY_LOCK=true` is for local development only. Without
`SUPABASE_SERVICE_ROLE_KEY`, the app refuses to save (fail closed) so two
instances cannot corrupt the ledger.

### Local demo (no credentials)

To try the whole UI without Google or Supabase, run with the explicit demo flag:

```bash
LOCAL_DEMO=true npm run dev      # http://localhost:3000
```

Demo mode signs you in as Bendahara automatically and seeds three books, a few
KKs, and sample transactions in memory. Use the banner buttons to switch to
Ketua RT and check the read-only view. Everything is lost when the server
stops. The flag is refused when `NODE_ENV=production`; it is never enabled just
because credentials are missing. See
[docs/implementation-phase-1.md](docs/implementation-phase-1.md#local-demo-mode).

## Status

Phase 1 is implemented: sheet tabs and write protocol, auth, cash-book master
data, KK master data, manual income/expense input, edit, last-row delete, and
paired transfers. Dues, arrears, routine expenses, dashboard, and reports are
phase 2+ (PRD §9).
