# Google Sheets as the system of record

**Status:** accepted 1 December 2026 — supersedes ADR 0005 (database) and ADR 0006 (history import).

## Context

The RT Bendahara already uses the spreadsheet `LAPORAN IURAN BULANAN WARGA RT 31 RW 06 PERUM SURYA RESIDENCE 2026` and knows it well. The product owner decided that transaction, dues, and KK master data stay in that spreadsheet, and that Supabase is used only for user accounts and roles.

## Decision

- **Google Sheets is the only place business data lives.** One file, existing tabs preserved, new tabs added (ADR 0015).
- **The file written is the same spreadsheet** in use today — not a copy, not a new file. The only changes are added supporting tabs and an `ID` column in the cash tabs; the contents of existing rows are untouched.
- **Supabase stores only `auth.users` and `profiles.role`.** There are no cash, KK, or dues tables in Postgres.
- **The app is the only writer.** Humans read through the app or directly in the sheet, but do not type into the ledger tabs once the parallel run is over.
- All writes go through the Next.js server with a service account; there are no Google credentials in the browser.
- How to create and rotate the credentials: [../setup-google-service-account.md](../setup-google-service-account.md).
- Writes are serialized with a write lock in Supabase so two devices do not overwrite each other.

## Consequences

What we gain:

- The Bendahara still holds "the file"; the data can be opened without the app and is not locked inside the system.
- No import or migration is needed: the 2026 history is readable straight from the existing sheet.
- No extra database cost; the Supabase free tier is enough for auth.

What we give up, knowingly:

- **No atomic transactions.** Serialization happens in the app; if the process dies midway, a row can be half-written. That is why every write is verified by re-reading it.
- **Save latency of 0.3–1.5 s** per round-trip to Google.
- **API quota** of about 60 writes/minute per account. Enough for normal use; bulk imports must be a single batch call.
- **No Row Level Security.** Authorization exists only on the server. One authorization bug means the data is open to any logged-in user.
- **Manual edits are not audited.** The app can detect a broken balance chain, but it cannot prevent it or record who changed a cell.
- **Platform limits:** 10 million cells per spreadsheet, and cell types (date, number) depend on the spreadsheet locale.
- **Aggregate reports are computed in the app** from raw rows, not with SQL. At ~3,000 transactions/year this is still cheap with a 60-second cache.
- **The shared file also contains personal data.** Because the same file is used, anyone with the link or editor access can read head-of-household names and per-KK dues history. File permissions must be reviewed before the `KK` and `IURAN` tabs are filled: the "anyone with the link" sharing should be revoked and replaced with per-account access.
- **Editor access to the file means anyone can change figures without going through the app.** This is why the ledger tabs are locked after the parallel run, and why the editor list is kept minimal.

## Permissions required

- The app's service account: **Editor** on that file only, nothing wider. No access to other Drive content.
- Bendahara and Ketua RT: read access (Ketua RT) and editor access (Bendahara) only if they want to open it directly; the app remains the main path.
- RW: read access is enough, or simply receiving the `.xlsx` export — no access to the original file is needed.

## Rejected

- **Postgres in Supabase as the database** (ADR 0005). Rejected by the product owner because the data must stay in the spreadsheet.
- **Two-way sync between sheet and database.** Two sources of truth produce different figures and hard-to-trace bugs.
- **An app that only reads the sheet.** It cannot prevent mis-entry, duplicate input, or a corrupted balance.

## Binding rules

1. One writer: the app server only.
2. One lock: read–compute–write always inside the same lock.
3. Every row has a uuid ID for idempotency.
4. Every write is verified by re-reading the last row.
5. The balance chain is validated on every read; if it is broken, writing is blocked.
