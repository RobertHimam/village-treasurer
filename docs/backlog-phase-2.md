# Backlog — phase 2 and later

Items deliberately deferred. None of them blocks phase 1.

## Lists and filters

- **Transaction list:** month filter (default: current month) and server-side
  pagination (50–100 rows, "muat lebih banyak"). At ~3,000 rows a year the whole
  tab is too much to render at once on a phone.
- **KK list:** search by house number or head name, plus an active/inactive
  filter. ~90 rows are safe to filter on the client.
- **Audit list:** date range and book filter (the AUDIT tab is append-only and
  already stores the fields needed).

## Accessibility polish

- Wrap every radio group in `fieldset`/`legend` (the transaction form does this;
  the transfer form has no radio group yet).
- Connect every `FieldError` to its input with `aria-describedby` (done for the
  transaction form; extend to Buku and KK forms).
- `aria-label` on every icon-only button, including the row actions (partly
  done; review after the next UI change).
- Touch targets of at least 44 px on all interactive elements; the primary
  buttons are `min-h-11` (44 px) today, secondary icon buttons are 36–40 px.
- `scope="col"` on every `th` and a `<caption>` on data tables (scope is set in
  the shared table component; captions are still missing).
- Card titles render as `h3`; check the heading order on every page.
- `aria-current="page"` on book chips and nav items (done for both).
- Re-test the phone layout at 360 px and with a screen reader once real data and
  a signed-in session are available.

## Performance and operations

- **The 60-second read cache is per process.** On Vercel each instance keeps its
  own copy, so two instances can show different figures for up to a minute.
  Writes always re-read fresh, so this only affects display. A shared cache
  (Upstash/Redis) or `revalidateTag` would make reads consistent across
  instances.
- **The login rate limiter is per process** for the same reason. A shared store
  would make the limit global.
- Consider a scheduled weekly `.xlsx` export (PRD backup requirement).
- Housekeeping for `AUDIT`: prune `transfer_pending` rows whose transfer was
  never completed. The app already ignores them; this is only to keep the log
  tidy.

## Features (from the PRD, not phase 1)

- Iuran Wajib, rates per period, multi-period payment, Kuitansi.
- Arrears (Tunggakan + Matriks).
- Routine expense drafts and confirmation.
- DANSOS benefit quick buttons.
- Dashboard month summary.
- Excel `.xlsx` export for the Laporan menu (ADR 0027); the Laporan menu + PDF
  export are implemented (ADR 0026–0038).
- Onboarding NextStepJS for Bendahara dan Ketua RT (8-step internal tour,
  Panduan replay button): implemented, committed, and deployed (ADR 0039–0047).
- Parallel run and locking the ledger tabs for manual editing.

## UI/UX redesign "Ledger clarity, built for one hand" (ADR 0048–0050)

Status 22 December 2026: implemented in the working tree and APPROVE by code,
security, and UI reviewers; **not yet committed, pushed, or deployed**.

- Verified: 484 tests / 43 files pass; lint, `tsc`, and production build are
  clean; browser checks in demo mode at 1440×900, tablet 640/768/1023, phone
  390×844 and 360×800 for both roles; four report PDFs return 200; onboarding
  8 steps; `/login` with Supabase dummy config; `/iuran-warga`.
- Not yet verified: real Supabase login/accounts, real Google Sheets, Vercel
  production runtime; physical screen reader, keyboard, touch, and print
  dialog; automated pixel comparison. The Iuran/Transfer `loadError` branches
  and the pending-payment recovery form were covered by mocked render tests,
  not triggered in a real browser; server errors on the Iuran form were not
  forced through the UI.

Optional P3 follow-ups:

- Non-field errors on the transaction edit form are not rendered in the UI
  (pre-existing behaviour, not a regression of the redesign).
- React render tests for `WriteProvider` and the form-sync hooks are still
  source contracts plus pure helpers.
- Tour card text can go stale if the viewport crosses the 1024px breakpoint
  mid-tour (sidebar/menu target text does not switch variant until restart).
- Pending-payment recovery form has not been exercised in a real browser.
