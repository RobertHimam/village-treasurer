# App shell and list-first page layout

**Status:** accepted 4 December 2026. Supplements ADR 0016 (visual design).
Does not change ADR 0009 (delete policy), 0015 (write protocol) or the PRD.

> **Amandemen 22 Desember 2026 (ADR 0048, ADR 0049, ADR 0050):** token visual mengikuti ADR 0048 (Inter, palet baru, kartu `rounded-2xl`, ring fokus biru). Detail shell yang berubah: item aktif biru di atas `blue-soft`; topbar desktop 56px berisi tanggal panjang WIB dan chip status dari server; mobile memakai app bar, drawer, dan bottom tab bar 5 item (Ringkasan, Transaksi, Iuran, Laporan, Menu); grup sidebar kini Ringkasan, Kas, Iuran, Laporan, Data. Isi Ringkasan diperbarui oleh ADR 0049; pola pesan mutasi, sinkronisasi form, dan pengelompokan transfer diatur ADR 0050. Ketentuan lain (list-first, form di sheet, `?aksi=baru`, filter di URL, tanpa scroll horizontal di HP kecuali matriks) tetap berlaku.

## Problem

Every page stacked a create form above the list in the same scroll. On a phone
the list started below a full form, so a treasurer who only wanted to look up a
receipt had to scroll past an input panel, and the top navigation was a
horizontal tab bar that overflowed at 360px.

## Decision

1. **App shell.** From 1024px the app has a fixed 240px left sidebar with the
   brand, grouped navigation (Ringkasan, Kas, Iuran, Data) and, at the bottom,
   the signed-in email, role badge and Keluar. Below 1024px the sidebar is
   replaced by a top app bar with a menu button and a left drawer holding the
   same navigation, badge and Keluar. The horizontal tab bar is removed.
   The demo banner stays at the very top and is compact (one line on desktop).
   The active item is muted background, navy text and a 2px left bar.

2. **Page pattern.** Every screen is
   `<PageHeader title description action>` → optional KPI row → one card whose
   content is the toolbar (search/filter) plus the list. At most one primary
   action per header, on the right, rendered only for Bendahara. The Ketua RT
   sees the same header with no write action at all, not a disabled one; the
   server-side `requireBendahara` remains the real guard.

3. **Forms live in a sheet.** Creating a transaction, a transfer, a book, a KK,
   a rate or a dues payment opens a right-side panel (440–480px) built on
   `@radix-ui/react-dialog`; on phones it covers the bottom up to 92dvh and is
   full width. The panel has a title and description for assistive technology,
   a close button, Escape handling and an overlay click. After a successful
   submit the panel closes and a compact success banner appears above the list.
   The panel can be deep-linked with `?aksi=baru`, which the dashboard CTA uses.
   The panel is rendered by the page, so it never blocks the list from loading.

4. **Ringkasan at `/`.** The old redirect to `/transaksi` is gone; `/` renders
   the overview: total balance, dues collected this month, this year's arrears
   and active households, then balances per book, the five most recent
   transactions and the five largest arrears, plus the "Terima iuran" action.
   Both roles may read it.

5. **Filters are part of the URL where they matter.** The selected book
   (`?buku=`) and the arrears year/view (`?tahun=`, `?tampilan=`) stay in the
   query string so a reload or a shared link keeps the same view. Search boxes
   and small filters are component state; they only narrow already-loaded rows
   and never trigger a write.

6. **Quality floor.** Touch targets are at least 44px, focus is visible via the
   existing `:focus-visible` rule, amounts use `tabular-nums`, every list has an
   empty state with an icon, explanation and (when allowed) a CTA, and the
   loading skeleton mirrors the new layout. No gradients, glass, emoji or
   decorative animation, per ADR 0016.
7. **No horizontal scrolling on phones.** From 360px every list renders as
   stacked cards or rows below `sm`, and as a table from `sm` up, so row actions
   are never off-screen; only the arrears matrix keeps a horizontal scroll,
   with a sticky header row and a sticky first column. The mobile drawer uses
   the same Radix Dialog focus behaviour as the sheet, and the dashboard is
   called "Ringkasan" both in the sidebar and as its page title.

## Consequences

- Only the data-read calls the pages already made are used; no business logic,
  server action or repository signature changed.
- `components/app-nav.tsx` is deleted and replaced by
  `components/shell/navigation.tsx` plus the sidebar/drawer components.
- The UI contract tests were updated only where they pointed at the old
  structure (nav file, receipt list location); behavioural assertions are
  unchanged.
