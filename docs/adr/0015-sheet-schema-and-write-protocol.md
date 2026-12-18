# Tab schema and write protocol

**Status:** accepted 1 December 2026. Supplements ADR 0014.

## Tabs

One spreadsheet holds the existing tabs (used as they are) and the new tabs.

| Tab | Purpose | Columns |
| --- | --- | --- |
| `KAS RT`, `KAS DANSOS`, `KAS 17 AGUSTUS` | Ledger per cash book | Tanggal, Nama Kegiatan, Pemasukan, Pengeluaran, Saldo, ID |
| `BUKU` | List of cash books | ID, Nama, Tab, Deskripsi, Aktif |
| `KK` | KK master data | ID, Nomor Rumah, Nama Kepala Keluarga, Aktif, Tanggal Mulai |
| `TARIF` | Dues rate per period | ID, Tahun, Berlaku Dari, Total, Kas RT, DANSOS, 17-an |
| `IURAN` | Payment per period | ID, No Kuitansi, KK ID, Tanggal Bayar, Periode Tahun, Periode Bulan, Nominal, Tarif ID, Dicatat Oleh |
| `BEBAN` | Routine expense template | ID, Nama, Buku ID, Tipe, Nominal, Aktif |
| `BEBAN_BULAN` | Draft and confirmation of monthly expenses | ID, Beban ID, Tahun, Bulan, Nominal, Status, Transaksi ID |
| `PENGATURAN` | App settings | Kunci, Nilai |
| `AUDIT` | Change trail | Waktu, Pengguna, Entitas, Entitas ID, Aksi, Field, Nilai Lama, Nilai Baru |
| `REKAP_LEGACY` | Dues recap Jan–Jun 2026 | Tahun, Bulan, Jumlah KK Bayar, Total, Kas RT, DANSOS, 17-an |

Column rules:

- The `ID` column in the ledger is a uuid and is hidden; its value is never changed.
- The `Saldo` column on new rows contains the formula `=E{row-1}+C{row}-D{row}`, written with the `USER_ENTERED` option.
- `IURAN` has one row per period paid; unique key `(KK ID, Periode Tahun, Periode Bulan)`.
- No `SCAN` formula and no array formula spanning future rows, because those block row appends.

## Write protocol

Order of one save:

1. Take the lock in Supabase (`write_lock`).
2. Read the last row of the target tab (from cache if still fresh).
3. Compute the balance and validate (book active, amount, period not yet paid, rate matches).
4. `values.append` with `valueInputOption=USER_ENTERED`, one call per tab.
5. Re-read the last row; compare the computed balance with the formula value.
6. Write the `AUDIT` row.
7. Release the lock.

Additional rules:

- **Idempotency:** the client sends a uuid per submit; the server rejects it if the ID already exists.
- **Retry:** only for network failures before the append; after an append, verify first and do not blindly repeat.
- **Call limits:** at most 4 API calls per payment, 2 per ordinary transaction.
- **Cache:** 60 seconds per tab, dropped after a write.
- **Delete:** only the last row of a book, using `batchUpdate` `deleteDimension`; deleting a transfer deletes both sides.
- **Manual edits:** validated through the balance chain; if it is broken, the app refuses to write and shows the first inconsistent row.
- **Locale:** the spreadsheet uses the `id_ID` locale so that `dd/mm/yyyy` and the thousands separator match the app's input.

## What we do not do

- Write one call per row during a bulk import.
- Store the balance as a static, editable number.
- Insert a column in the middle, because that would shift columns already used by existing reports.
