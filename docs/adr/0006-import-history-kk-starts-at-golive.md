# Import 2026 history, KK reports start at go-live

**Status:** superseded by [0014](0014-google-sheets-as-system-of-record.md) — there is no import. The 2026 history stays in the spreadsheet, which is now the database. The rule that per-KK reports start at go-live still applies.

At cut-over the full 2026 transaction history is imported from the old spreadsheet, so every book has a continuous record from January 2026 and the running balance matches what the RT already published.

The old sheet only records *how many* KK paid per month, not which ones. So KK-level data (who paid, arrears per household) has no history: per-KK reports begin on the go-live date and show earlier months as "tidak tercatat per KK", never as unpaid.

Consequence: the monthly dues (iuran) recap has two eras. Jan–Nov 2026 shows the KK count from the sheet; from go-live onward it shows real per-KK records. Reports label which era a row comes from.
