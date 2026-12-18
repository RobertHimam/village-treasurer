# Stack: Next.js on Supabase

**Status:** partly superseded by [0014](0014-google-sheets-as-system-of-record.md) — Supabase now holds accounts and roles only, not the database. Next.js, Tailwind, and shadcn/ui are still in use.

- **Next.js (App Router) + React** — one codebase for screens, server actions, and the Excel/PDF export routes.
- **Tailwind CSS + shadcn/ui** — responsive by default, so the same app works on the RT's office laptop and the treasurer's phone while collecting dues.
- **Supabase (Postgres)** — database, row-level security, and auth in one service. The schema is plain Postgres, so the data stays portable.

Rejected: a separate Go backend with MySQL. It would mean a second deploy target, hand-written auth, and hand-written migrations for a one-treasurer app; Supabase covers all three out of the box.

Constraint that follows: no offline mode. The app needs a connection; a dropped signal means a failed save, not a local queue.
