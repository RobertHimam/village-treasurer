# Dues rate is versioned per period

The monthly dues amount is stored per year (or per period when it changes mid-year), not as one global setting. A payment is always valued at the rate of the period it settles.

So an arrears payment for 2026 collected in 2027 still splits as 57.000 / 5.000 / 3.000 — the 2026 split — even after the rate rises. Reports for 2026 keep their original numbers forever.

Consequence: changing the rate creates a new rate row with an effective date; it never edits the old one.
