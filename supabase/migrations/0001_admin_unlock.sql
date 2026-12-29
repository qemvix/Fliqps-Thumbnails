-- Tables used by the admin-unlock Edge Function.
-- RLS is on with no policies, so only the server (service role) can read or write them.

create table if not exists public.admin_unlock_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ip text,
  succeeded boolean not null default false,
  attempted_at timestamptz not null default now()
);

create index if not exists admin_unlock_attempts_user_idx
  on public.admin_unlock_attempts (user_id, attempted_at);
create index if not exists admin_unlock_attempts_ip_idx
  on public.admin_unlock_attempts (ip, attempted_at);

create table if not exists public.admin_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.admin_unlock_attempts enable row level security;
alter table public.admin_sessions enable row level security;
