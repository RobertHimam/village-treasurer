# Host on Supabase cloud and Vercel

The database lives in Supabase cloud and the app in Vercel. Both free tiers cover this scale: one RT, a handful of users, a few thousand transactions a year.

What that buys: HTTPS and a domain without configuration, daily database backups handled by Supabase, and deploys by pushing to the main branch — no server to patch, no cron to babysit.

Rejected: a self-managed VPS. It costs money monthly and makes the RT responsible for OS updates, TLS renewal, and backup rotation, which is exactly the kind of work that stops happening after the first busy month.
