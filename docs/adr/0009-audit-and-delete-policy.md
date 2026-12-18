# Edits are logged, deletes are last-row only

Two rules, chosen so the running balance is always trustworthy:

1. **Every edit is audited.** A change writes a row to an audit log with who, when, the field, and the old and new value. The transaction itself is updated in place — the ledger shows the corrected figure, the log holds the history.
2. **Deleting is allowed only for the most recent transaction of a book.** Deleting a row in the middle would leave every balance below it wrong, and no audit log can repair a printed report. Older mistakes are fixed by editing, not deleting.

Ketua RT can read the audit log. Bendahara writes to it implicitly through edits.
