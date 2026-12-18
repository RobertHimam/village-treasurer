# Phase 1 implementation notes

**Scope:** sheet tabs + write protocol, authentication, Buku Kas master data, KK
master data, manual income/expense transactions, and transfers between books.
Dues/arrears, routine expenses, dashboard and reports are **not** part of phase 1
(PRD §9).

**Status:** implemented and hardened after the code, security and UI reviews.
`npm run lint`, `npm run build`, and `npm test` pass with the Google Sheets API
mocked. Nothing has been written to the real spreadsheet.

---

## 1. Run it locally

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # http://localhost:3000
```

| Variable | Used for |
| --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Service-account JWT |
| `GOOGLE_PRIVATE_KEY` | Service-account JWT (literal `\n`) |
| `GOOGLE_SPREADSHEET_ID` | The single spreadsheet |
| `NEXT_PUBLIC_SUPABASE_URL` | Auth |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Auth (browser-safe) |
| `SUPABASE_SERVICE_ROLE_KEY` | `profiles` lookup and the write lock — required to save |
| `WRITE_LOCK_TTL_SECONDS` (optional) | Lock lease, default 30 s, renewed during long saves |
| `ALLOW_IN_MEMORY_LOCK` (dev only) | Explicitly allow the in-memory lock without Supabase |

### Local demo mode

No Google or Supabase credentials are needed to try the UI:

```bash
LOCAL_DEMO=true npm run dev      # http://localhost:3000
```

- The flag is explicit. An empty credential set never enables the demo, and
  `LOCAL_DEMO=true` throws at startup and on every request when
  `NODE_ENV=production` (`instrumentation.ts`, `lib/server/demo.ts`).
- Auth is local: the user is signed in as Bendahara, and the banner switches to
  Ketua RT so the read-only view can be checked. No Supabase client is created.
- Data lives in an in-memory implementation of the same `SheetsApi` the real
  client uses (`lib/demo/sheets.ts`), so every server action still runs the full
  lock → read → validate → append → verify → AUDIT protocol. The seed has three
  books (KAS RT, KAS DANSOS, KAS 17 AGUSTUS), five KK rows, sample transactions,
  and one half-written transfer so the “Transfer belum lengkap” badge is
  visible.
- Changes disappear when the server stops. Normal mode is unchanged: with real
  credentials the app still uses Google Sheets and Supabase.

## 2. Prerequisite: migrate the Saldo array formula (B1)

The real ledger tabs carry an array formula (SCAN) anchored in the Saldo column.
ADR 0015 forbids it because it blocks row appends. **This migration is required
before the first transaction.**

```bash
npm run bootstrap:sheets -- --migrate-scan          # dry run
npm run bootstrap:sheets -- --migrate-scan --apply  # writes
```

What it does:

1. Reads the first Saldo cells with `valueRenderOption=FORMULA` and detects a
   formula in the header, an array function (SCAN/ARRAYFORMULA/MAP/BYROW/…), or
   any formula that is not the app's per-row balance. It also detects an
   **interrupted** migration: a `Saldo` header with an empty balance cell on a
   data row.
2. Recomputes every balance from Pemasukan/Pengeluaran and prints a before/after
   summary. If the recomputed figures differ from what the sheet shows, it stops
   and exits non-zero (even in dry-run), unless `--force`.
3. Tries to write the values first. Only when Sheets rejects the write because
   the array formula owns the column does it clear the column, restore the
   header, and write again (two phases). Nothing is cleared before that attempt,
   so an interrupted run always leaves the figures recomputable.
4. Writes a **dense** `E2:E{lastRow}` block: computed values on data rows and an
   empty cell on blank rows. A blank row in the middle keeps its position, so no
   balance shifts upward.
5. Verifies every written cell **by row number**, then removes any leftover
   formula below the last data row.

If a previous run died after clearing the column, the same command finishes the
job: it sees the `Saldo` header with empty cells and rebuilds them from
Pemasukan/Pengeluaran. If the sheet has a blank row in the middle, the values
stay on their original rows; the app still blocks new writes until that gap is
removed, and the migration prints that warning.

Normal bootstrap refuses to continue while a spanning formula is present:

```bash
npm run bootstrap:sheets              # stops with a clear message
npm run bootstrap:sheets -- --apply   # same, writes nothing
```

After the migration, new rows use `=E{row-1}+C{row}-D{row}` (row 2 uses
`=0+C2-D2` because row 1 is the header).

## 3. Supabase setup

1. Run `supabase/migrations/0001_phase1_auth_and_lock.sql`.
2. **Disable public sign-up** (Dashboard → Authentication → Sign In / Providers →
   Email). Verify with a `signUp` call using the anon key: it must fail with
   "Signups not allowed".
3. Create accounts manually; the trigger inserts a `profiles` row with role
   `ketua_rt`. Promote the treasurer with a manual SQL update.

The migration creates:

- `profiles(id, email, role)` with `role in ('bendahara','ketua_rt')`, RLS so a
  user reads only their own row.
- `handle_new_user()` which **always** inserts `ketua_rt` and ignores
  `raw_user_meta_data.role`, plus a guard trigger that normalises any unknown
  role to `ketua_rt`.
- `write_lock(id, holder, locked_at, expires_at)` and
  `acquire_write_lock` / `renew_write_lock` / `release_write_lock`.
  Acquiring is one atomic conditional `UPDATE`. A session-level
  `SELECT … FOR UPDATE` cannot stay open across serverless requests, so the row
  carries a lease instead; that also recovers from a crashed writer.

Fail closed (K1): the server reads the role only from `profiles`. A signed-in
account with no profile row, or with an unknown role, is sent to
`/akses-ditolak` — it is not silently treated as read-only.

## 4. Code map

```
app/
  login/                     login page + form (server action, rate limited)
  akses-ditolak/             signed in but no usable role
  (app)/                     authenticated shell + loading/error states
    transaksi/               list, create, inline edit, delete
    transfer/                paired transfer form
    buku/                    book master data
    kk/                      household master data
  actions/                   server actions (auth, books, kk, transactions, transfers)
components/ui/               shadcn/ui primitives
lib/domain/                  pure logic: money, dates, validation, ledger chain, audit diff
lib/sheets/                  server-only Google Sheets layer
  auth.ts                    service-account JWT → access token
  api.ts                     Sheets v4 REST client (fetch)
  bootstrap.ts               pure helpers for the tab/Saldo migration
  cache.ts                   60 s per-tab read cache (display only)
  range.ts                   A1 range quoting
  sanitize.ts                formula-injection escaping
  repositories.ts            ledger, BUKU, KK, AUDIT readers/writers
  lock.ts                    write lock (Supabase lease + in-memory for tests)
  service.ts                 write protocol and business operations
lib/supabase/                auth clients, cookie hardening, proxy session refresh
lib/server/                  env, auth guards, action results, rate limit, wiring
supabase/migrations/         profiles + write_lock
scripts/bootstrap-sheets.ts  tab bootstrap + Saldo migration
tests/                       Vitest unit + msw integration tests
```

## 5. Write protocol (as implemented)

Every save runs, in this order:

1. `lock.acquire(holder)` — Supabase lease; renewed before each append/verify.
2. **Fresh** read of the target tab. The 60-second cache is never used for a
   write decision (B2/T3): a stale row number would point the formula at the
   wrong row.
3. Validate: book exists and is active, date not in the future, description
   1–200 characters, whole rupiah > 0, **ID is a uuid**, idempotency ID not
   already present, balance chain intact, and no blank row in the middle.
4. `values.append` with `valueInputOption=USER_ENTERED`; the balance cell is the
   formula `=E{row-1}+C{row}-D{row}`.
5. Re-read the written `Saldo` cell and compare with the computed balance.
6. On mismatch: write an `AUDIT` failure row, throw an **unverified** result, and
   do not append again.
7. On success: write `AUDIT` (one row per changed field for edits).
8. Release the lock in `finally`.

Cell values:

- **Dates are written as ISO `yyyy-mm-dd`** (M4). Sheets parses that
  unambiguously regardless of locale; the UI still shows `dd/mm/yyyy`.
- **Every string is escaped** so a value starting with `=`, `+`, `-` or `@`
  stays text (T1). This covers descriptions, book names, KK names, and AUDIT
  values.
- **Row IDs must be uuids.** The transfer and transaction actions check them,
  and the service rejects any other ID before writing; the write helper escapes
  the ID column as well, so a missed validation path still cannot store a
  formula (N1).
- **Every range quotes the tab name** (`'KAS RT'!A2:F`) because tab names
  contain spaces (M5).

## 6. Decisions taken

- **Transfers write their pairing marker first.** An `AUDIT` row with
  `aksi=transfer_pending` and `field=pasangan` is written before the two ledger
  rows, then a final `aksi=transfer` row after verification. If the second side
  fails verification, both rows are already linked, visible as a pair, and can be
  deleted together (M1). The list labels a row as a transfer from this data, not
  from its description (Nanami #10).
- **Deleting a transfer** requires both sides to be the last row of their book;
  the server returns that status to the UI so the button is disabled with an
  explanation, and the error names the other book.
- **Editing recalculates only the Saldo cells that change**, grouped into
  contiguous ranges. A description-only edit writes no Saldo cell (M2).
- **A blank row between data rows blocks writes** with the row number, because
  `=E{row-1}+…` would read across the gap.
- **BUKU and KK mutations take the same lock** as transactions and re-read the
  table inside it (M3).
- **Book tabs cannot collide with system tabs** (`BUKU`, `KK`, `AUDIT`, the
  ledger tabs, …), case-insensitively (S1). Tab names are sanitised for the
  characters Sheets rejects.
- **A book with transactions cannot be deleted**, and neither can a KK with an
  `IURAN` row. Deleting a book removes only its `BUKU` row; the sheet is left in
  place so no data disappears.
- **Legacy rows without an ID are read-only** and labelled "Hanya baca".
- **Verification failure is a separate status** ("unverified") with a reload
  button; the idempotency key rotates so a resubmit cannot collide with the row
  that may already exist.
- **Transfers cannot be edited**; delete and recreate keeps the pair intact.
- **Lock fail-closed:** without `SUPABASE_SERVICE_ROLE_KEY` the app refuses to
  save. The in-memory lock requires `ALLOW_IN_MEMORY_LOCK=true` and is for local
  development only (T2).
- **Session cookies** are `httpOnly`, `SameSite=Lax`, 30 days, `secure` in
  production; responses carry CSP, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, and `Permissions-Policy` (S2).
- **Login is rate limited** to 5 attempts per 15 minutes per IP and per email
  (S3). The limiter is in process memory, so it is per instance; Supabase Auth
  also throttles sign-ins.
- **Errors are mapped** to short Indonesian messages plus a code (`S-403`,
  `S-NET`, `K-101`, …). Technical detail stays in the server log. Page-level
  read failures use the same mapping, so raw Google text never reaches the UI
  (Nanami #15, N2).
- **A half-written transfer is labelled** "Transfer belum lengkap" and the user
  is told to delete the remaining side. A pending marker whose rows were never
  written is ignored, so it cannot block an unrelated row (item 8).
- **HSTS** is sent for one year (`max-age=31536000`), without preload (N3).

## 7. Tests

`tests/unit` — money/date parsing, transaction/transfer/KK/book validation
(including reserved tab names and unknown transaction types), ledger parsing,
blank-row detection, balance-chain detection, selective balance writes, audit
diff, Saldo-array detection and static balance recomputation, range quoting,
formula sanitisation, login rate limiting, and fail-closed lock configuration.

`tests/integration` (msw intercepts `oauth2.googleapis.com` and
`sheets.googleapis.com`; an in-memory fake evaluates the balance formula):

- exact protocol order: lock → read → append → verify → audit → release;
- formula written instead of a static balance; ISO dates; quoted ranges;
- **stale cache ignored**: an external row appended after a cached read still
  produces the correct next row number and formula (B2);
- duplicate client UUID rejected without writing;
- broken balance chain and blank rows block writes and name the row;
- verification mismatch writes an AUDIT failure, appends once, releases the lock;
- edit writes one AUDIT row per field and rewrites only changed Saldo cells;
- delete only the last row; a non-last row is refused;
- transfer writes two linked rows, warns over balance, requires force, keeps a
  pending pairing when the second side fails verification, deletes both sides,
  and refuses a non-last pair;
- formula-injection strings are stored as text in rows, BUKU, KK, and AUDIT;
- book creation adds the sheet tab and header row; tab rename is blocked when
  the book has transactions; a book with transactions cannot be deleted;
- KK uniqueness; deletion blocked when an `IURAN` row exists;
- **authorization**: `ketua_rt` is rejected by every mutating server action, an
  account without a profile is redirected to the no-access page, and anonymous
  users are sent to login (K1);
- **IDs**: a transfer or transaction with a formula in its ID is rejected before
  any write, no cell stores the formula, and AUDIT stays clean; a pending marker
  with no rows is ignored (N1, item 8);
- **Saldo migration**: a ledger with a blank row in the middle keeps its last
  balance on the original row (not shifted), a blocked array formula is handled
  in two phases, an interrupted migration is detected and rebuilt, and a
  mismatch exits non-zero (Cacat 1, Cacat 2, item 4);
- UI contract: the transaction form is keyed by book and sends `bookId` as a
  hidden field (Nanami #1), the phone layout exists, and no developer terms leak
  into the UI copy;
- **local demo**: the flag is off without `LOCAL_DEMO`, on in development/test,
  and throws in production; a demo server action writes to the in-memory store;
  Ketua RT is still rejected by the write guard; and the banner copy is present
  only on demo pages.

## 8. Not verifiable without real credentials

- Actual Google Sheets API behaviour: `USER_ENTERED` parsing of ISO dates under
  the `id_ID` locale, formula evaluation, `append` placement, `deleteDimension`,
  column hiding, quoted tab names with spaces, and clearing an array formula.
- Supabase Auth sign-in, the `profiles` RLS policy, the trigger, and the
  `write_lock` RPCs (including renew) against a real project.
- Whether the real spreadsheet's balance chain is consistent; the app refuses to
  write if it is not, and shows the first bad row.
- Real network latency, the 60 s cache (per process), and the login limiter
  (per instance).

No commit, push, deploy, or real spreadsheet write was made.
