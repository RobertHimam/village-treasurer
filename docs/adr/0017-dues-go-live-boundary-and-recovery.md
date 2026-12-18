# Per-KK recording boundary and recoverable dues payments

**Status:** accepted 4 December 2026. Supplements ADR 0006, 0010, 0011, 0015.

Two technical decisions from the Phase 2 review.

## 1. Per-KK recording boundary

ADR 0006 and PRD §5.4 say per-KK reports and arrears start empty at go-live; earlier months were only recorded as monthly aggregates (`REKAP_LEGACY`) and must read "tidak tercatat per KK", never "unpaid".

The boundary is stored as one `PENGATURAN` row:

| Kunci | Nilai |
| --- | --- |
| `mulai_catat_per_kk` | ISO date, usually the first day of the go-live month |

- `npm run bootstrap:sheets -- --apply --recording-start=YYYY-MM-DD` writes the row once; an existing row is never overwritten.
- `getArrears` reads the row and passes it to `deriveArrears`. A period before that month becomes matrix state `not_recorded` and is excluded from entries, totals and `missingRates`.
- Without the row the boundary is the **current month**, so an unconfigured sheet never bills the aggregate-only history. This is the safe default, not "everything since the first rate".
- A period already settled by an `IURAN` row stays `paid` even if it is before the boundary, so real records are never hidden.
- The KK's own `Tanggal Mulai` still applies: a period before the KK joined is `not_due` (and payment is rejected by validation).

## 2. Recoverable dues payment

ADR 0015 orders one payment as four appends (IURAN plus three ledgers). A crash between them used to leave IURAN marking the periods paid while a book was missing its split, and the retry was refused by the idempotency check.

Following the `transfer_pending` pattern:

1. Inside the lock, before the first append, write an `AUDIT` row: entitas `iuran`, aksi `iuran_pending`, field `pemulihan`, nilai baru = JSON payload (receipt number, KK, periods, split, and the exact row ids of IURAN and the three ledgers, with their expected balances).
2. Append IURAN and the three ledgers as before, then verify.
3. On success write aksi `iuran_final` with the same payload, then the ordinary `create` row.
4. On any failure the pending marker stays. `/iuran` lists it with what is already written per tab and two actions, both inside the lock:
   - **Lanjutkan** (`resumeDuesPayment`): appends only tabs that are entirely missing, re-verifies tabs that are complete, finalizes; it never appends a row twice.
   - **Batalkan** (`cancelDuesPayment`): deletes the rows of that payment if they are still the last rows of their tabs, then records `iuran_batal`; the periods become payable again.
5. A partial tab (some but not all of a payment's rows) is not repaired automatically: the user is told to cancel and inspect the sheet, because a per-tab append cannot produce that state.
6. A pending payment **reserves its receipt number**: `nextReceiptSequence` counts existing IURAN rows *and* the numbers held by pending markers, so a second payment for other periods cannot share it. `resumeDuesPayment` also refuses to finalize when a row of another payment already carries that number. A cancelled payment frees its number for reuse, since its rows are gone.
7. Cancelling requires the payment's rows to be one unbroken block at the end of each tab. `deleteDimension` deletes a contiguous range, so a manual row typed between them would be removed too; the check compares the number of rows in the range with the number of payment ids and refuses (asking the treasurer to tidy the sheet) instead of deleting a foreign row.

The same payment id is refused as "already saved" only when the marker is `final`. While it is `pending`, a new submit with the same id is refused with a recovery message, and a new payment for the same periods is blocked by the period validation until the pending one is finished or cancelled.
