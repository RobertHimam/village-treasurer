# Two roles, no approval workflow

The app has exactly two roles:

- **Bendahara** — records transactions, manages KK master data, confirms monthly routine expenses, and can delete or correct entries.
- **Ketua RT** — read-only: sees every book, balance, and report, but cannot create, edit, or delete anything.

There is no approval step. A transaction recorded by the Bendahara is final the moment it is saved; nothing sits in a pending queue. The alternative — a submit/approve flow — was rejected because the RT has one treasurer who is trusted with the cash, and a queue would only create stale "pending" numbers that do not match the real balance.
