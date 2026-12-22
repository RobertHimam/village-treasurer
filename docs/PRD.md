# PRD — Kas RT 31 / RW 06 Surya Residence

**Status:** v1 scope locked; data architecture revised 1 December 2026 (Sheets as the database)
**Product owner:** Bendahara RT 31
**Last updated:** 22 December 2026

---

## 1. Summary

A web app to manage the cash of a single RT: record monthly household dues that split automatically across three cash books, record expenses, and produce in/out reports per book.

The app's interface for the spreadsheet `LAPORAN IURAN BULANAN WARGA RT 31 RW 06 PERUM SURYA RESIDENCE 2026`. **The same spreadsheet remains the database**: every transaction, dues, KK, and rate row lives there (ADR 0014). The app is the only writer; humans only read.

**Problems solved**

| Problem in the spreadsheet | Current consequence | Fix in the app |
| --- | --- | --- |
| Dues are recorded as *number of KK* per month, not per KK | Cannot tell who has not paid; arrears untracked | Per-KK recording, automatic arrears list |
| Running balance uses a hand-maintained `SCAN` formula | One row pasted wrong makes every balance below it wrong | Balance computed by the app and written as a per-row formula; existing rows untouched |
| Three separate sheets with no links between them | Transfers between books recorded twice by hand, prone to mismatched figures | Transfer as a single paired transaction |
| No change trail | Nobody knows who changed an amount, or when | Audit log for every change made through the app (manual sheet edits are not audited) |
| Reports rebuilt by hand every month | Repetitive manual work | Automatic monthly recap, PDF export (Excel export deferred, ADR 0027) |

**Architecture shape (ADR 0014, 0015)**

The app writes to the spreadsheet through the Google Sheets API under a single write lock, and Supabase stores only accounts and roles. Accepted consequences: every save waits on Google (±0.3–1.5 s), there are no atomic transactions on the sheet side (serialized in the app), and manual sheet edits do not reach the audit log.

**Definition of success for v1**

1. The Bendahara can record one dues payment in under 20 seconds from a phone.
2. The monthly recap (collected, target, number of KK unpaid) appears with no manual arithmetic.
3. Each book's in/out report can be downloaded as PDF (Excel export deferred, ADR 0027) with figures identical to the screen.
4. No discrepancy between the app balance and the physical cash at month end.

---

## 2. Users and roles

| Role | Who | Permissions |
| --- | --- | --- |
| **Bendahara** (treasurer) | RT treasurer | Input/edit transactions, manage KK, confirm routine expenses, manage rates, view reports and download report PDFs, view audit log |
| **Ketua RT** (RT chair) | RT chair | View all books, reports, and the audit log; download report PDFs. Cannot create, change, or delete |

- No approval flow. A transaction is final when saved (ADR 0002).
- Both Bendahara and Ketua RT can open the **Laporan** menu at `/laporan` and download report PDFs; the menu is read-only for both roles and requires login (ADR 0030).
- Both Bendahara and Ketua RT get the **Onboarding** tour after login, with content tailored to the role; the tour is read-only, and the **Panduan** button in the sidebar/drawer footer replays it at any time. The public `/iuran-warga` page is not part of onboarding (ADR 0039, 0045, §3.13).
- Residents have no account and do not log in (ADR 0019).
- Residents and the public can open the public **Halaman Iuran Warga** page at `/iuran-warga` without logging in (ADR 0019, 0025). It is read-only and shows active KK only: house number, head-of-household name, monthly dues status for the selected year, and a status legend. It does not show dues amounts, totals, payment dates, receipt numbers, or cash book data (ADR 0020–0024).
- The public page adds no `warga` role or account. Supabase keeps only `bendahara` and `ketua_rt` accounts (ADR 0019).
- Authentication via Supabase Auth (email + password). No self-registration; accounts are created manually.
- Supabase stores only `auth.users` and `profiles.role`. No cash, KK, or dues data in Supabase (ADR 0014).

---

## 3. v1 scope

### 3.1 Cash books

- The Bendahara creates cash books freely (not a fixed list). At least three initial books: **Kas RT**, **Kas DANSOS**, **Kas 17-an**.
- Each book has a name, an optional description, and an active/inactive status.
- An inactive book keeps its history and balance but cannot be selected for new transactions.
- **Consolidated balance** = the sum of the balances of all active books, shown on the dashboard.
- A book cannot be deleted once it has transactions.

### 3.2 Transactions

Required fields per transaction:

| Field | Rule |
| --- | --- |
| Date | Defaults to today, cannot be in the future |
| Description | Free text, 1–200 characters |
| Type | In or Out |
| Amount | Whole rupiah, > 0 |
| Cash book | Exactly one book |

- No category, receipt number, payee name, or attachment (deferred — see §7).
- The running balance is computed from transactions + opening balance, not stored as an editable number. In the sheet, each new row carries the formula `=E{row-1}+C{row}-D{row}`.
- **Edit** is allowed at any time; every change is recorded in the audit log (old value → new value).
- **Delete** is allowed only for the last transaction in its book (ADR 0009).
- Existing rows without an `ID` (legacy spreadsheet rows) are read-only and marked **Baris lama** in the transaction list; new rows written by the app can be edited or deleted as usual (ADR 0050).

### 3.3 Transfers between books

- One transfer produces two rows: out of the source book, into the destination book, linked to each other.
- Fields: date, source book, destination book, amount, description.
- Source book ≠ destination book. Amount > 0 and must not exceed the source book's balance (warning; can be forced after confirmation).
- A transfer is **not** counted as income or expense in the consolidated recap.
- Deleting either side deletes its pair.
- On the Transfer page, transfers in **Transfer terakhir** are grouped by the AUDIT transfer status (`groupId`), not guessed from date, amount, or description; a pair whose status is incomplete is marked **Transfer belum lengkap**. History includes rows from inactive books, while balance cards and the transfer form use active books only. If the data cannot be read, history, balances, and form are hidden behind a clear message (ADR 0050).

### 3.4 KK master data

Four columns only:

| Field | Rule |
| --- | --- |
| House number / block | Required, unique |
| Head of household name | Required |
| Status | Active / Inactive (moved out) |
| Start date | Date the household joined the RT |

- An inactive KK does not appear in the collection list and is not counted in the dues target for months after its inactive date.
- A KK cannot be deleted once it has a payment; use the Inactive status instead.
- Bulk import via CSV/Excel (see §5.3); manual add/edit one at a time is also available.

### 3.5 Iuran Wajib (mandatory dues)

**Rate per period (ADR 0007)**

- Rates are stored per year, with the split: Kas RT, DANSOS, Kas 17-an.
- Initial 2026 rate: **Rp 65.000** = Kas RT 57.000 + DANSOS 5.000 + Kas 17-an 3.000.
- Changing the rate creates a new rate row with an effective date; old rows are not modified.
- Arrears are always valued at the rate of their original period.

**Recording a payment**

- Pick a KK → tick the periods being paid (may be more than one month, ADR 0010).
- The total is automatic = the sum of the rates of the ticked periods. The amount handed over must match exactly; there is no partial payment or overpayment.
- One payment produces one numbered **Kuitansi** for the total, plus three incoming transactions (Kas RT, DANSOS, 17-an) for each period paid.
- A payment can be recorded at any time, including for past periods (arrears settled).
- The date received is different from the period paid; both are stored.

**Iuran page summary (ADR 0049)**

- The Iuran page shows four KPIs (collected this month, total receipts, KK in arrears for the current year, active KK) and a **Rekap {Bulan Tahun}** card for the current WIB month computed from real receipts by `buildMonthlyRecap`:
  - target = current period rate × active KK; collected = total receipts dated in the current WIB month; N of M = unique active KK with a receipt that month; percent with one decimal comma; variance = collected − target; split across Kas RT, DANSOS, Kas 17-an.
  - If no rate exists for the month, the card says so ("Belum ada tarif…") instead of showing a fake zero; read failures show an error, not invented numbers.
- This Iuran page card is not the **Rekap Iuran Bulanan** report in the Laporan menu (§3.9, §5.4); the report keeps the `mulai_catat_per_kk` source boundary.

**Kuitansi**

- Number format `KT-YYYYMM-####`, unique, not editable.
- Shown on screen after saving: number, KK name, periods paid, split detail, total, date, treasurer name.
- Can be reopened at any time from the KK's payment history.
- Laid out as a white card (max 760px) with organisation header and address ("Perum Surya Residence · Damarsi, Buduran, Sidoarjo"), two info boxes, a period table (desktop) or list (mobile), a validity note, and the Bendahara signature block. Printing the receipt keeps it clean: shell sidebar, topbar, mobile bars, and helper banners are hidden (ADR 0048).

### 3.6 Arrears

Two tabs on one page (ADR 0011):

- **Tunggakan** — list of KK in arrears, sorted by the oldest unpaid period. Columns: house number, KK name, number of unpaid periods, rupiah total.
- **Matriks** — KK as rows, periods as columns (Jan–Dec of the selected year), a tick for paid.

Rules:

- Counts only periods already past, and only KK that were active during that period.
- The current month is not counted as arrears until the month ends.
- The page uses a Daftar/Matriks segmented control and a year selector (current year and the two previous years) kept in the URL. On phones, the Daftar view shows the first five KK with **Lihat riwayat** (the unpaid periods from `entry.unpaid`) per row and **Tampilkan semua**; the Matriks view keeps horizontal scroll with sticky header and first column (ADR 0018, 0048).

### 3.7 Routine expenses

- A routine expense template contains: name, source cash book, amount formula.
- Three initial templates:
  | Name | Book | Amount |
  | --- | --- | --- |
  | Iuran Sampah | Kas RT | Rp 20.000 × number of active KK |
  | Iuran RW | Kas RT | Rp 1.905.000 (fixed, editable) |
  | Fee Iuran | Kas RT | Rp 3.000 × number of KK that paid that month |
- At the start of each month the app prepares a **draft** of the routine expenses. The Bendahara reviews and confirms; only after confirmation is a transaction created.
- A draft's amount can be changed before confirmation, or the draft can be skipped that month.
- No automatic posting (ADR 0012).

### 3.8 DANSOS benefits

- Quick buttons **Santunan Sakit** (illness benefit) and **Santunan Kematian** (death benefit).
- Initial rates: illness Rp 200.000, death Rp 250.000; editable in settings.
- The form is pre-filled: type, amount, Kas DANSOS book, Out type. The Bendahara only types the resident's name in the description.
- Still an ordinary expense transaction in the Kas DANSOS book.

### 3.9 Reports and export (ADR 0003, 0026–0038)

The **Laporan** menu lives at `/laporan` and has four tabs on one page (ADR 0026, 0037): **Buku Kas**, **Rekap Iuran Bulanan**, **Tunggakan**, **Konsolidasi**. It is internal: Bendahara and Ketua RT must log in, and both can view the reports and download PDFs; it is read-only for both roles (ADR 0030).

| Report | Content |
| --- | --- |
| Cash book | One cash book per report, chosen with a book selector (inactive books included). Columns Date, Description, In, Out, Balance, with the opening balance on the top row (ADR 0031) |
| Monthly dues recap | Per month: source tab, number of KK paid, target (active KK × rate), collected, variance (collected − target), split per book. The source per month follows the `mulai_catat_per_kk` boundary (§5.4, ADR 0038) |
| Arrears | Summary and the arrears list as per the Tunggakan tab; no 12-month matrix. Uses the calendar year of the report period's end date (ADR 0032, 0033) |
| Consolidation | Closing balance of each book + total **Saldo Konsolidasi** at the end date of the report period (ADR 0034) |

- **Report period:** one global filter with three modes: monthly, yearly, or a free range (ADR 0029). The default is the current year (yearly mode, WIB). The active tab, period, and selected book are kept in the URL; screen and PDF use the same period and data.
- **PDF:** every report has **Unduh PDF**; the server builds the PDF from the same data and calculation as the screen and sends it as a `.pdf` file download, with no browser print dialog (ADR 0028). The PDF carries the letterhead (RT 31 / RW 06, Perum Surya Residence, Damarsi Buduran Sidoarjo), the report title, the period or reference date, page numbers, and signature lines for the Ketua RT and Bendahara (titles only, no names; ADR 0035).
- **Failure policy:** the PDF is refused for corrupt data (Sheets read failure, broken balance chain, empty ledger row) with a readable message; light warnings (period without a rate, no arrears, no transactions) still produce a PDF with a note (ADR 0036).
- **Excel deferred:** export to **Excel (.xlsx)** is deferred to a later stage; ADR 0003 (screen + Excel + PDF from the same query) remains the long-term target (ADR 0027).
- Figures on screen and in the PDF come from the same query. The Laporan page shows the **"Angka layar = angka PDF"** chip only when the PDF is actually available for the current tab/period (not blocked by corrupt data); this chip is a UI cue only. The redesign (ADR 0048) does not change the PDF format, route, or contents.

### 3.10 Fiscal year (ADR 0004)

- A year is a reporting period, not a reset.
- When a new year starts, each book's closing balance becomes its opening balance for the following year, recorded as an "Saldo Awal" (opening balance) entry dated 1 January.
- Last year's history stays intact and remains reportable.

### 3.11 Dashboard / Ringkasan (ADR 0008, 0049)

The home page at `/` is **Ringkasan**, readable by both roles. From the top (desktop):

1. **Four KPI cards** — Total saldo (sum of book balances), Iuran bulan ini (total receipts dated in the current WIB month), Tunggakan {tahun} (total arrears from `getArrears`), and KK aktif.
2. **Saldo per buku** — balance of each book with a segmented bar of its share.
3. **Tunggakan teratas** — the five households with the largest arrears from `getArrears` (full list in `/tunggakan`).
4. **Transaksi terbaru** — the five latest transaction rows across books, each showing its book name.

On phones the total balance appears first as a navy hero card with a compact per-book legend (`formatRupiahCompact`) and compact KPI tiles; the same sections follow. Empty, unconfigured, and read-error states say so plainly; no sample figures are shown. Quick actions (**Catat transaksi**, **Terima iuran**) appear only for the Bendahara.

### 3.12 Audit log

- Records: time, user, entity, action (create/edit/delete), field, old value, new value.
- Shown as a history page filterable by date and by book. Read-only for both roles.
- Only actions through the app are recorded. If someone types directly in the spreadsheet there is no audit row; the app can only detect it through balance-chain validation (§4.3).

### 3.13 Onboarding / Panduan penggunaan (ADR 0039–0047)

- **Who and when:** both Bendahara and Ketua RT get a step-by-step **Onboarding** tour built with NextStepJS. It starts automatically once per account in each browser after login, on the first internal page loaded (currently `/transaksi`), until that account has completed or skipped it in that browser (ADR 0039, 0040, 0041).
- **Steps (8):** Pembuka, Navigasi, Ringkasan, Transaksi, Iuran, Tunggakan, Laporan, and a closing step back on Ringkasan (ADR 0042, 0047). The navigation step introduces all sidebar groups and menus (Ringkasan, Kas, Iuran, Laporan, Data, including Transfer, Buku Kas, Tarif, KK, and Iuran Warga) without opening each page.
- **Core pages visited:** Ringkasan (`/`), Transaksi (`/transaksi`), Iuran (`/iuran`), Tunggakan (`/tunggakan`), and Laporan (`/laporan`). Transfer, Buku Kas, Tarif, KK, and Iuran Warga are introduced only in the navigation step (ADR 0042).
- **Role-specific content:** Bendahara sees steps about the **Catat transaksi** and **Terima iuran** actions; Ketua RT gets the read-only tour about reading data, monitoring arrears, and downloading reports, with no write buttons highlighted (ADR 0039). Both roles see the **Unduh PDF** step on Laporan.
- **Completion and replay:** the seen status is stored in the browser's `localStorage` per account and tour version (`kasrt.onboarding.v1:<userId>`, no email), with no Supabase schema or permission change. **Selesai**, **Lewati**, and **Esc** all mark the tour as seen. The **Panduan** button in the sidebar/drawer footer replays the tour for the active role at any time without changing that status (ADR 0041, 0045).
- **Ending:** finishing the tour leaves the user on Ringkasan; skipping or pressing Esc mid-tour stays on the current page (ADR 0047).
- **Desktop vs phone:** at 1024px and up the navigation step highlights the sidebar; below 1024px (phone/tablet) it highlights the top-bar menu button and page content. The mobile drawer is not opened automatically; step order and content are the same (ADR 0044).
- **Demo mode:** behaves like production; each demo role has its own storage key, so switching role in the demo banner starts that role's tour once if not yet seen (ADR 0046).
- **Visual and read-only:** a custom tour card built from the app's Card/Button components and Lucide icons follows the ADR 0048 visual system (Inter, `rounded-2xl`, new blue/navy tokens), with Indonesian labels (Lewati, Sebelumnya, Berikutnya, Selesai, "Langkah X dari Y") and 44px touch targets (ADR 0043, 0048). The card steps with `scrollOffset: 12` so the spotlight ring is not clipped at the viewport top; while a tour is active the background is `inert`; on close, focus returns to the trigger, or to the visible **Panduan** button (desktop) / menu button (phone) when there is no visible trigger. A target hidden by a resize mid-tour does not restart the tour; the card is shifted back inside the viewport. The tour never writes to Google Sheets, Supabase, or `AUDIT`; `/login` and `/iuran-warga` have no tour (ADR 0039, 0041).

### 3.14 UI/UX: visual system, shell, and page behaviour (ADR 0016 superseded by ADR 0048–0050)

**Visual system (ADR 0048).** Applies to every screen on the canvas: internal pages, `/login`, `/iuran-warga`, receipts, write sheets, onboarding cards, and the demo banner. Report PDFs (`/laporan/pdf`) do not change.

- **Type:** Inter via `next/font/google` (self-hosted; CSP `font-src 'self' data:` unchanged), with system sans fallback.
- **Colours (light mode):** canvas `#F6F8FB`, surface `#FFFFFF`, ink `#0F172A`, ink-soft `#334155`, muted `#64748B`, border `#E2E8F0`, line-soft `#EEF2F6`, blue `#2563EB` / blue-soft `#EFF6FF`, navy `#0B1B33`, emerald `#059669` / emerald-soft `#ECFDF5`, rose `#E11D48` / rose-soft `#FFF1F2`, amber `#D97706` / amber-soft `#FFFBEB`.
- **Components:** cards `rounded-2xl` with `shadow-card`; controls `h-11 rounded-lg`; pills/badges `rounded-full`; Lucide icons; no emoji, glass, or gradients. Sheet forms open as a right-side panel from `sm` up and as a bottom sheet on phones.
- **Focus, touch, motion:** soft blue focus ring (visible outline and 4px ring on controls); touch targets at least 44px; numbers use `tabular-nums`. Page enter 220ms (`app/(app)/template.tsx`), sheet/drawer 280ms `cubic-bezier(0.22, 1, 0.36, 1)`, micro transitions 150ms; `prefers-reduced-motion: reduce` sets animation/transition durations to 0ms.

**Shell (ADR 0018 as amended by ADR 0048).**

- **Desktop (≥1024px):** white 240px sidebar with groups RINGKASAN, KAS, IURAN, LAPORAN, DATA (Ringkasan; Transaksi, Transfer, Buku Kas; Iuran, Tunggakan, Tarif, Iuran Warga; Laporan; KK). Active item is blue on blue-soft. Footer: initial avatar, email, role pill, **Panduan**, **Keluar**. A 56px topbar shows the long Indonesian date (WIB, `formatDateLongID`, e.g. "Selasa, 22 Desember 2026") and a status chip from the server: production shows **"Tersinkron dengan spreadsheet"** (emerald dot), demo shows **"Mode demo"** (amber dot). The chip reflects the app mode, not a live sync check. There is no bell icon because the app has no notifications.
- **Phone/tablet (<1024px):** app bar with brand and 44px menu button (`#tour-menu-button`) opening the left drawer (`#tour-drawer-nav`, containing navigation, account, **Panduan**, **Keluar**), plus a fixed bottom tab bar with five items: Ringkasan, Transaksi, Iuran, Laporan, Menu (opens the same drawer; no duplicate ids). Content has safe bottom padding; there is no status chip on mobile.
- **Demo banner:** amber, at the very top, one compact line ("Mode demo: data sementara" on phones), with role switch; it never reaches production.

**Pages and new behaviour.**

- **Transaksi:** book tabs stay in the URL (`?buku=`); KPI row (book balance, transaction count, total in, total out for the current year); desktop table and phone cards; legacy rows without an `ID` carry the **Baris lama** badge and are read-only; **Catat transaksi** opens in a sheet. Form feedback patterns follow ADR 0050 (see below).
- **Transfer:** three balance cards for active books; **Transfer terakhir** grouped from AUDIT transfer status (ADR 0050); the form uses active books only; if data fails to load, history, balances, and form are hidden with an explanatory message.
- **Buku Kas, Tarif, KK:** same data and actions with the new visual system; KPI tiles per page and phone cards instead of wide tables; the KK list keeps its existing search/filter behaviour.
- **Iuran:** KPI row and the **Rekap {Bulan Tahun}** card (§3.5); receipt list; **Terima iuran** sheet with period chips, automatic nominal, and the existing idempotency key. A server error on the form is not forced in browser tests; read failures show an error state, not zero figures.
- **Tunggakan:** Daftar/Matriks segment and year pills (current year and two previous years) in the URL; on phones the Daftar view shows the first five KK with **Lihat riwayat** from `entry.unpaid` and **Tampilkan semua**; Matriks keeps horizontal scroll with sticky header and first column.
- **Laporan:** four tabs, GET period/book filters, one primary **Unduh PDF** per active tab, and the **"Angka layar = angka PDF"** chip only when the PDF is available; screen numbers and PDF are unchanged (ADR 0026–0038).
- **Kuitansi:** white card max 760px, organisation header and address, two info boxes, period table/list, validity note and Bendahara signature; print CSS hides the shell and helper banners.
- **Login:** split screen, navy brand panel on the left and **Masuk** card on the right, with a show/hide password toggle; no self-registration, no shell, no tour.
- **Iuran Warga:** white public topbar with desktop year pills and a GET year dropdown on phones; legend for the five statuses (Lunas, Belum lunas, Tidak tercatat, Belum jatuh tempo, Belum ada tarif); 12-month table on desktop and a phone matrix whose first column is sticky and which scrolls horizontally to the latest month while Jan–Des stay in the DOM; `noindex`; no nominal, receipt number, internal IDs, shell, or tour. Access and privacy rules are unchanged (ADR 0019–0025).

**Form and feedback patterns (ADR 0050).**

- Only the newest mutation result is shown where edit and delete have separate messages (`latestMutationFeedback` / `useLatestMutationFeedback`), so stale success messages never stack.
- Form controls (radio, select, checkbox) resynchronise after an error or reset via `useActionSyncKey`; transaction edit fields are controlled and stale field errors disappear as soon as the field is edited (`useEditedActionFields`).
- Closing or succeeding a sheet removes `?aksi=baru` via `hrefWithoutAksi` while keeping other parameters such as `?buku=` and `?kk=`.
- No business logic, validation, URL scheme, auth, demo cookie, security header, spreadsheet schema, or write action changes are introduced by these UI patterns.

---

## 4. Data model

Business data lives in **Google Sheets** (ADR 0014): one spreadsheet, existing tabs preserved, new tabs added. Supabase stores only accounts and roles.

The file written is **the spreadsheet already in use**, not a copy. The only additions are supporting tabs and an `ID` column in the cash tabs; existing rows are not modified. The app's service account gets **Editor access to that file only**.

### 4.1 Tabs and columns

**Ledger — one tab per cash book.** Columns A–E already exist in the current sheet; column F is new.

| Tab | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- |
| `KAS RT`, `KAS DANSOS`, `KAS 17 AGUSTUS` | Tanggal | Nama Kegiatan | Pemasukan | Pengeluaran | Saldo | ID |

- Existing rows are **not modified**. The app only appends rows below them.
- The `Saldo` column on new rows is written as the formula `=E{row-1}+C{row}-D{row}`, not a static number.
- The `ID` column holds a uuid for idempotency and audit; the column is hidden.

Column headers stay in Indonesian because they are the sheet's existing headers.

**Supporting tabs:**

| Tab | Columns |
| --- | --- |
| `BUKU` | ID, Nama, Tab, Deskripsi, Aktif |
| `KK` | ID, Nomor Rumah, Nama Kepala Keluarga, Aktif, Tanggal Mulai |
| `TARIF` | ID, Tahun, Berlaku Dari, Total, Kas RT, DANSOS, 17-an |
| `IURAN` | ID, No Kuitansi, KK ID, Tanggal Bayar, Periode Tahun, Periode Bulan, Nominal, Tarif ID, Dicatat Oleh |
| `BEBAN` | ID, Nama, Buku ID, Tipe, Nominal, Aktif — tipe: `tetap`, `per_kk_aktif`, `per_kk_bayar` |
| `BEBAN_BULAN` | ID, Beban ID, Tahun, Bulan, Nominal, Status, Transaksi ID — status: `draf`, `konfirmasi`, `dilewati` |
| `PENGATURAN` | Kunci, Nilai — benefit rates, treasurer name, RT chair name, active year |
| `AUDIT` | Waktu, Pengguna, Entitas, Entitas ID, Aksi, Field, Nilai Lama, Nilai Baru |
| `REKAP_LEGACY` | Tahun, Bulan, Jumlah KK Bayar, Total, Kas RT, DANSOS, 17-an |

- `IURAN` stores **one row per period paid**, not one row per receipt. Unique key: `(KK ID, Periode Tahun, Periode Bulan)`.
- The total of one receipt = the sum of `Nominal` across all rows with the same `No Kuitansi`.

### 4.2 Derived rules

- Book balance = the `Saldo` value on the last row of that book's tab.
- A KK is paid for a period = there is an `IURAN` row with that `(KK ID, year, month)`.
- "Number of KK that paid month X" = the count of unique `KK ID` in `IURAN` for period X; this figure fills the Fee Iuran template.
- `IURAN` is the source for arrears; the cash tabs are the source for balances. Both are written in one locked operation; the receipt total in `IURAN` must equal the sum of the cash rows created for that receipt.
- No Row Level Security. Authorization happens in the Next.js server; roles are read from `profiles` in Supabase.

### 4.3 Write protocol

1. **Single writer.** Only the app server writes, using the Google service account. The browser never holds credentials.
2. **Write lock.** Read–compute–write is wrapped in one lock row in Supabase (`write_lock`, `select … for update`). Two devices saving at once queue up and do not overwrite each other.
3. **Idempotency.** The client sends a uuid per submit; the server rejects an ID that already exists in the target tab, so a double click or retry does not create a duplicate row.
4. **Batch.** One payment = 1 append to `IURAN` (N rows) + 1 append to each cash tab involved. At most 4 API calls, not one call per row.
5. **Verification.** After writing, the server re-reads the last row and compares the computed balance with the formula value. A mismatch is recorded as a failure in `AUDIT` and the user is asked to retry.
6. **Cache.** Read results are cached for 60 seconds per tab and dropped after a write, so the dashboard does not call Google repeatedly.
7. **Manual edits.** Humans should not type in the ledger tabs. If they do, the app validates the balance chain on every read: a broken chain → on-screen warning, and writing is blocked until it is fixed.

---

## 5. Spreadsheet preparation

No database import: the 2026 history is already in the sheet and stays there (ADR 0014).

### 5.1 2026 transactions

- The `KAS RT`, `KAS DANSOS`, `KAS 17 AGUSTUS` tabs are read as they are. Jan–Nov 2026 rows stay where they are, not copied and not modified.
- The "Pindahan Bulan Desember 2025" (December 2025 carry-over) row remains each book's opening balance:

  | Book | Opening balance as of 1 Jan 2026 |
  | --- | --- |
  | Kas RT | Rp 7.246.800 |
  | Kas DANSOS | Rp 10.568.000 |
  | Kas 17-an | Rp 1.242.000 |
  | **Total** | **Rp 19.056.800** |
- Validation on first run: the balance on the last row of each tab must equal the opening balance plus all 2026 movements. If it differs, the app refuses to write and shows the difference.

### 5.2 2026 dues recap

- The "number of KK paid" figure per month is copied once into the `REKAP_LEGACY` tab: year, month, KK count, total, split per book.
- For the current data, `REKAP_LEGACY` holds January–November 2026; December 2026 onward is recorded per KK in `IURAN` (ADR 0038).
- This tab is for reporting only. It does **not** create `IURAN` rows and does **not** affect arrears.

### 5.3 KK

- The ~88 KK list is filled into the `KK` tab — directly in the sheet, through the app form, or by uploading `docs/templates/kk-import.csv` (columns `house_no, head_name, is_active, joined_on`).
- Validation: `house_no` unique and non-empty; failed rows are reported row by row, and the rest still import.

### 5.4 Per-KK reporting boundary

- Per-KK reports and arrears **start empty** from the date the app is used.
- Months before that are shown as **"tidak tercatat per KK"** (not recorded per household), not as "unpaid".
- The monthly recap (**Rekap Iuran Bulanan**) chooses each month's source by the `mulai_catat_per_kk` boundary (ADR 0038):
  - months **before** the boundary month come from `REKAP_LEGACY`;
  - months **from** the boundary month come from `IURAN`.
- With the current 2026 data (`mulai_catat_per_kk = 2026-12-01`), January–November 2026 use `REKAP_LEGACY` and December 2026 uses `IURAN`. The boundary is not hard-coded; changing `mulai_catat_per_kk` moves it.
- Every recap row is labelled with its source. A month before the boundary with no `REKAP_LEGACY` row is shown without figures ("no data") and with a note, not as Rp 0.
- `REKAP_LEGACY` is for reporting only: it does **not** create `IURAN` rows and does **not** affect arrears/Tunggakan.

### 5.5 Parallel run before the ledger is locked

- For the first two weeks, the app and manual bookkeeping run side by side.
- At the end of each week, every book's balance in the app must equal the manual balance. A difference is a bug, not something to "fix later".
- Once it passes, the ledger tabs are locked for manual editing (protected range). Only the app's service account may write.

### 5.6 File permissions

- The same file is shared with the RW and residents, so before the `KK` and `IURAN` tabs are filled, the "anyone with the link" sharing is revoked and access is switched to per-account.
- The app's service account: Editor on that file only.
- The RW only needs the monthly `.xlsx` export; no access to the original file.
- Credential setup steps: [setup-google-service-account.md](setup-google-service-account.md).

---

## 6. Non-functional requirements

| Aspect | Target |
| --- | --- |
| Stack | Next.js (App Router) + React + Tailwind + shadcn/ui + Google Sheets API (ADR 0014, 0015); Inter via `next/font/google` and Lucide icons (ADR 0048); NextStepJS + `motion` for the internal onboarding tour (ADR 0039, 0043, 0048) |
| Auth | Supabase Auth + `profiles` table (roles only); no business data in Supabase |
| Hosting | Vercel for the app, Supabase cloud for auth (ADR 0013) |
| Responsive | Phone screens from 360px up; dues input optimized for one hand; desktop sidebar/topbar from 1024px, phone app bar + drawer + bottom tab bar below 1024px (ADR 0044, 0048) |
| Accessibility | Touch targets at least 44px, visible soft blue focus ring, status not conveyed by colour alone, `prefers-reduced-motion` respected (ADR 0043, 0048) |
| Performance | Save 0.3–1.5 s (round-trip to Google); reads from cache < 300 ms; dashboard < 1 s with a warm cache |
| Security | Service account on the server only; every action is role-checked on the server, not only in the UI; no RLS because the data is not in Postgres |
| Backup | Google Sheets version history + weekly `.xlsx` export to separate storage |
| Platform limits | 10 million cells per spreadsheet; ~3,000 transactions/year is far below the limit |
| Offline | **Not supported.** A dropped signal = failed save, shown clearly |
| Language | The whole interface is in Indonesian; number format `Rp 1.234.567`; date `dd/mm/yyyy` |

---

## 7. Out of scope for v1

Deferred, not rejected:

- Resident login and accounts, and other transparency portals; the public Halaman Iuran Warga page (`/iuran-warga`) is in scope (ADR 0019, §2)
- WhatsApp notifications/reminders
- 12-month trend charts
- Offline mode / PWA
- Multi-RT in one installation
- Spending categories and per-category recap
- Photo/PDF attachment of receipts
- Double-entry bookkeeping
- Printed receipts (v1 shows them on screen only)
- Automatic arrears reminders

---

## 8. Open questions

1. **88 or 91 KK?** The spreadsheet writes "88-KK" on the Iuran Sampah row, but the January and March payments recorded 91 KK. If 91 is correct, the waste expense should be Rp 1.820.000, not Rp 1.760.000 — and that Rp 60.000/month gap has been there since January. This must be settled before the KK master data is filled.
2. **Monthly fee in a month with few payments.** June had only 43 KK paying → fee Rp 129.000, even though the waste and RW expenses stayed at full amount. Is the fee really only for the KK that pay (the current assumption), or should it stay per active KK?
3. **The app becomes the single writer.** Two-week parallel run (§5.5), then the ledger tabs are locked. Before that date, manual edits are still allowed and are not audited.
4. **The label "Pindahan Bulan Desember 2024" in the Kas DANSOS sheet.** Probably a typo for 2025. It must be confirmed so the opening balance date is right.
5. **DANSOS benefits were never recorded as expenses.** The KAS DANSOS sheet contains only income up to June 2026 — not a single expense row, even though the illness/death benefit rates are already set. If the benefits really were paid, that data is lost. If not, there is no problem. It must be settled before the parallel run.
6. **"Angsur Uang Dansos Dan 17an" Rp 200.000 (May).** In Kas RT this is recorded as an expense, although the name says it is a loan to another book. In the app it should be a **Transfer** from Kas RT to Kas DANSOS/17-an, not spending. Confirm the direction and the pair.

---

## 9. Release plan

| Phase | Content | Usable outcome |
| --- | --- | --- |
| 1 | Sheet tabs + write protocol, auth, cash book master, KK master, manual transaction input | The Bendahara can record expenses & transfers |
| 2 | Iuran Wajib: rate per period, multi-period payment, receipt | Dues recorded per KK, arrears start forming |
| 3 | Routine expenses, quick benefits, dashboard | Complete monthly flow without a spreadsheet |
| 4 | Laporan menu + PDF export (Excel deferred, ADR 0027), audit log | Can print & hand over to the RW |
| 5 | 2-week parallel run, lock the ledger tabs | Go-live |

Phase 5 is the go-live gate: the app is not used for real data until its balance matches the manual records for two consecutive weeks.

---

## 10. Decision references

| ADR | Decision |
| --- | --- |
| [0001](adr/0001-single-village-tenancy.md) | One village/RT per installation, no `village_id` |
| [0002](adr/0002-two-roles-no-approval.md) | Two roles, no approval workflow |
| [0003](adr/0003-reports-excel-and-pdf.md) | Reports as screen + Excel + PDF |
| [0004](adr/0004-year-rollover.md) | Balances carry across years, history is kept |
| [0005](adr/0005-stack-nextjs-supabase.md) | Next.js + Supabase — **superseded by 0014** |
| [0006](adr/0006-import-history-kk-starts-at-golive.md) | Import 2026 history — **superseded by 0014** |
| [0007](adr/0007-dues-rate-per-period.md) | Dues rate per period, not a global number |
| [0008](adr/0008-dashboard-month-summary.md) | Dashboard: month summary first, ledger below |
| [0009](adr/0009-audit-and-delete-policy.md) | Audited edits, delete only the last row |
| [0010](adr/0010-multi-period-payment.md) | One payment can settle several periods |
| [0011](adr/0011-arrears-two-tabs.md) | Arrears page with two tabs |
| [0012](adr/0012-routine-drafts.md) | Routine expenses as drafts, no auto-post |
| [0013](adr/0013-hosting-supabase-vercel.md) | Hosting on Supabase cloud + Vercel |
| [0014](adr/0014-google-sheets-as-system-of-record.md) | Google Sheets as the database, Supabase for auth only |
| [0015](adr/0015-sheet-schema-and-write-protocol.md) | Tab schema and write protocol |
| [0016](adr/0016-visual-design-system.md) | Visual design system — **superseded by 0048** |
| [0018](adr/0018-app-shell-and-list-first-layout.md) | App shell and list-first page layout — **amended by 0048–0050** |
| [0026](adr/0026-reports-menu-and-scope.md) | Reports menu with four reports: Buku Kas, Rekap Iuran Bulanan, Tunggakan, Konsolidasi |
| [0027](adr/0027-report-pdf-export-first.md) | PDF export first; Excel export deferred, ADR 0003 remains the long-term target |
| [0028](adr/0028-server-generated-pdf-download.md) | PDF built on the server and downloaded as a file |
| [0029](adr/0029-report-global-period-filter.md) | One global report period filter (monthly, yearly, free range; default current year) stored in the URL |
| [0030](adr/0030-reports-route-and-menu.md) | `/laporan` in the sidebar group Laporan; Bendahara and Ketua RT, login required, read-only |
| [0031](adr/0031-cash-book-report-per-book.md) | Cash book report per book, chosen with a book selector |
| [0032](adr/0032-arrears-report-list-only.md) | Arrears report: summary and arrears list only, no matrix |
| [0033](adr/0033-arrears-report-period-year.md) | Arrears report uses the year of the report period's end date |
| [0034](adr/0034-consolidation-report-period-end.md) | Consolidation at the end date of the report period |
| [0035](adr/0035-pdf-signature-block-titles-only.md) | PDF signature block: Ketua RT and Bendahara titles only, no names |
| [0036](adr/0036-pdf-data-failure-policy.md) | PDF refused for corrupt data; light warnings still produce a PDF with notes |
| [0037](adr/0037-report-tabs-single-page.md) | Four report tabs on one page at `/laporan` |
| [0038](adr/0038-monthly-recap-source-boundary.md) | Monthly recap source follows the `mulai_catat_per_kk` boundary |
| [0039](adr/0039-onboarding-for-bendahara-and-ketua-rt.md) | Onboarding for Bendahara and Ketua RT, content tailored per role; public `/iuran-warga` excluded |
| [0040](adr/0040-onboarding-auto-start-once-and-replay.md) | Tour starts automatically once after login; Panduan button replays it |
| [0041](adr/0041-onboarding-progress-in-local-storage.md) | Seen status in browser `localStorage` per account and tour version; Selesai/Lewati/Esc mark it seen; no Supabase change |
| [0042](adr/0042-onboarding-tour-scope.md) | Tour covers the navigation step and five core pages: Ringkasan, Transaksi, Iuran, Tunggakan, Laporan |
| [0043](adr/0043-onboarding-custom-card-visual.md) | Custom tour card using app components, ADR 0048 visual system, Lucide icons, Indonesian labels, no emoji |
| [0044](adr/0044-onboarding-responsive-steps.md) | Responsive steps: desktop highlights the sidebar; below 1024px highlights the menu button and page content; drawer not opened automatically |
| [0045](adr/0045-onboarding-help-button-in-footer.md) | Panduan button in the sidebar/drawer footer, available to both roles on all internal pages |
| [0046](adr/0046-onboarding-in-demo-mode.md) | Demo mode behaves like production; each demo role has its own key and gets its tour once |
| [0047](adr/0047-onboarding-tour-ends-on-ringkasan.md) | Tour ends with a closing step on Ringkasan; Lewati/Esc mid-tour stays on the current page |
| [0048](adr/0048-ui-ux-redesign-ledger-clarity.md) | New visual system "Ledger clarity, built for one hand" (Inter, new tokens, motion) and shell: topbar status chip, mobile bottom tabs; supersedes ADR 0016; PDF unchanged |
| [0049](adr/0049-derived-summary-from-real-data.md) | Ringkasan KPI/top arrears and Iuran page **Rekap {Bulan Tahun}** computed from real data with honest empty/error states |
| [0050](adr/0050-derived-ui-state-patterns.md) | Transfer groups from AUDIT status; single latest mutation message, form control sync, edited-field error reset, contextual `?aksi=baru` cleanup |

Glossary of terms: [GLOSSARY.md](../GLOSSARY.md)
