# Dashboard: month summary first, ledger below

> **Amandemen 22 Desember 2026 (ADR 0049):** susunan Ringkasan yang berlaku saat ini adalah empat KPI (Total saldo, Iuran bulan ini, Tunggakan tahun berjalan, KK aktif), Saldo per buku dengan bar tersegmentasi, Tunggakan teratas (5 KK dari `getArrears`), dan Transaksi terbaru (5 baris). Rinciannya di ADR 0049 dan PRD §3.11.

The home screen leads with the current month, because the treasurer opens the app to answer "how much is still short this month":

1. **Summary cards** (*Kartu ringkasan*) — consolidated balance, dues collected vs target for this month, number of KK unpaid, total spending this month.
2. **Recent transactions table** (*Tabel transaksi terakhir*) — the last 10 rows across books, each linking to its own book.

Charts and 12-month trend lines are phase 2: a volunteer treasurer needs the shortage number, not a graph. Every card links to the filtered list behind it so the summary is never a dead end.
