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
- Onboarding NextStepJS for Bendahara and Ketua RT (8-step internal tour,
  Panduan replay button): implemented and verified locally, not yet
  committed/pushed/deployed (ADR 0039–0047).
- Parallel run and locking the ledger tabs for manual editing.
