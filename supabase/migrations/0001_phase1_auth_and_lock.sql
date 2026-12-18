-- Phase 1: Supabase auth roles + write lock (ADR 0014, 0015)
-- Supabase stores accounts and roles only. No cash, KK, or dues data here.

-- ---------------------------------------------------------------------------
-- Profiles: one row per auth user, role is the only business-relevant column.
-- Accounts are created manually; there is no self-registration.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  role text not null default 'ketua_rt'
    check (role in ('bendahara', 'ketua_rt')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Role only: bendahara (write) or ketua_rt (read-only). No business data.';

alter table public.profiles enable row level security;

drop policy if exists "profiles: read own row" on public.profiles;
create policy "profiles: read own row"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Every new account starts read-only. The role is NEVER taken from sign-up
-- metadata: anyone holding the anon key can call signUp with arbitrary
-- raw_user_meta_data, so trusting it would let a stranger become bendahara.
-- Promote the treasurer by hand:
--   update public.profiles set role = 'bendahara' where email = '...';
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'ketua_rt')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Belt and braces: if a profile already exists, its role can never be raised by
-- the sign-up path.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
as $$
begin
  if new.role not in ('bendahara', 'ketua_rt') then
    new.role := 'ketua_rt';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role
  before insert or update on public.profiles
  for each row execute function public.guard_profile_role();

create or replace function public.touch_profiles_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_profiles_updated_at();

-- ---------------------------------------------------------------------------
-- Write lock (Kunci Tulis).
--
-- A single row holds a lease. Acquiring is one atomic conditional UPDATE, which
-- is the stateless equivalent of SELECT ... FOR UPDATE: a serverless request
-- cannot keep a transaction open between the lock and the sheet writes, so the
-- lease (expires_at) makes a crashed writer recoverable instead of deadlocking.
-- Only the service role may call these functions.
-- ---------------------------------------------------------------------------
create table if not exists public.write_lock (
  id smallint primary key default 1 check (id = 1),
  holder text,
  locked_at timestamptz,
  expires_at timestamptz
);

insert into public.write_lock (id)
values (1)
on conflict (id) do nothing;

alter table public.write_lock enable row level security;
-- No policies on purpose: only the service role (server) touches this table.

create or replace function public.acquire_write_lock(
  p_holder text,
  p_ttl_seconds integer default 30
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  acquired boolean;
begin
  update public.write_lock
     set holder = p_holder,
         locked_at = now(),
         expires_at = now() + make_interval(secs => greatest(p_ttl_seconds, 5))
   where id = 1
     and (holder is null or expires_at is null or expires_at < now())
  returning true into acquired;

  return coalesce(acquired, false);
end;
$$;

-- Extend the lease while a slow save is still running. Only the current holder
-- can renew.
create or replace function public.renew_write_lock(
  p_holder text,
  p_ttl_seconds integer default 30
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  renewed boolean;
begin
  update public.write_lock
     set expires_at = now() + make_interval(secs => greatest(p_ttl_seconds, 5))
   where id = 1
     and holder = p_holder
     and expires_at > now()
  returning true into renewed;

  return coalesce(renewed, false);
end;
$$;

create or replace function public.release_write_lock(p_holder text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  released boolean;
begin
  update public.write_lock
     set holder = null,
         locked_at = null,
         expires_at = null
   where id = 1
     and holder = p_holder
  returning true into released;

  return coalesce(released, false);
end;
$$;

revoke all on function public.acquire_write_lock(text, integer) from public;
revoke all on function public.acquire_write_lock(text, integer) from anon;
revoke all on function public.acquire_write_lock(text, integer) from authenticated;
grant execute on function public.acquire_write_lock(text, integer) to service_role;

revoke all on function public.renew_write_lock(text, integer) from public;
revoke all on function public.renew_write_lock(text, integer) from anon;
revoke all on function public.renew_write_lock(text, integer) from authenticated;
grant execute on function public.renew_write_lock(text, integer) to service_role;

revoke all on function public.release_write_lock(text) from public;
revoke all on function public.release_write_lock(text) from anon;
revoke all on function public.release_write_lock(text) from authenticated;
grant execute on function public.release_write_lock(text) to service_role;
