-- Profiles, staff roles, editable site text with history, admin chat and profile pictures.
-- Run after 0001_admin_unlock.sql.

-- 1. Profiles: one row per account, created automatically when someone signs up.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Member' check (char_length(display_name) between 1 and 40),
  avatar_path text,
  role text not null default 'member' check (role in ('member', 'co_owner', 'owner')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  picked text;
begin
  picked := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    nullif(trim(split_part(new.email, '@', 1)), ''),
    'Member'
  );
  insert into public.profiles (id, display_name) values (new.id, left(picked, 40))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Give existing accounts a profile too.
insert into public.profiles (id, display_name)
select u.id, left(coalesce(
  nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
  nullif(trim(u.raw_user_meta_data->>'name'), ''),
  nullif(trim(split_part(u.email, '@', 1)), ''),
  'Member'), 40)
from auth.users u
on conflict (id) do nothing;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
-- Members can change their name and picture only. Roles can only be changed in the SQL editor.
grant update (display_name, avatar_path) on public.profiles to authenticated;

drop policy if exists "signed in users can see profiles" on public.profiles;
create policy "signed in users can see profiles" on public.profiles
  for select to authenticated using (true);

drop policy if exists "users can edit own profile" on public.profiles;
create policy "users can edit own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 2. Staff checks.
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('owner', 'co_owner')
  );
$$;

-- True only for staff who unlocked admin with the password and sent the matching token.
create or replace function public.check_admin_token(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_staff() and exists (
    select 1 from public.admin_sessions s
    where s.user_id = auth.uid()
      and s.expires_at > now()
      and s.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  );
$$;

-- 3. Editable site text. Empty text means the default wording on the page is shown.
create table if not exists public.site_content (
  key text primary key check (key in ('hero_lead', 'pricing_note', 'gallery_empty')),
  value text not null default '' check (char_length(value) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.site_versions (
  id bigint generated always as identity primary key,
  content_key text not null references public.site_content(key) on delete cascade,
  value text not null,
  saved_by uuid references auth.users(id) on delete set null,
  saved_at timestamptz not null default now()
);
create index if not exists site_versions_key_idx on public.site_versions (content_key, saved_at desc);

create or replace function public.stamp_site_content()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

drop trigger if exists stamp_site_content on public.site_content;
create trigger stamp_site_content
  before insert or update on public.site_content
  for each row execute function public.stamp_site_content();

create or replace function public.record_site_version()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.site_versions (content_key, value, saved_by)
  values (new.key, new.value, new.updated_by);
  return new;
end $$;

drop trigger if exists record_site_version on public.site_content;
create trigger record_site_version
  after insert or update on public.site_content
  for each row execute function public.record_site_version();

alter table public.site_content enable row level security;
alter table public.site_versions enable row level security;
revoke all on public.site_content from anon, authenticated;
revoke all on public.site_versions from anon, authenticated;
grant select on public.site_content to anon, authenticated;

drop policy if exists "anyone can read site text" on public.site_content;
create policy "anyone can read site text" on public.site_content
  for select to anon, authenticated using (true);

-- 4. Admin-only chat.
create table if not exists public.admin_messages (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  author_name text not null default 'Staff',
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists admin_messages_created_idx on public.admin_messages (created_at desc);

alter table public.admin_messages enable row level security;
revoke all on public.admin_messages from anon, authenticated;
grant select on public.admin_messages to authenticated;

drop policy if exists "staff can read admin chat" on public.admin_messages;
create policy "staff can read admin chat" on public.admin_messages
  for select to authenticated using (public.is_staff());

-- Live updates for the chat.
do $$ begin
  alter publication supabase_realtime add table public.admin_messages;
exception when duplicate_object then null;
end $$;

-- 5. Admin functions. The browser sends the admin token; the database checks it.
create or replace function public.admin_save_content(p_token text, p_key text, p_value text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.check_admin_token(p_token) then
    raise exception 'Admin unlock has expired. Unlock again.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_value, '')) > 2000 then
    raise exception 'That text is longer than 2,000 characters.' using errcode = '22001';
  end if;
  insert into public.site_content (key, value) values (p_key, coalesce(p_value, ''))
  on conflict (key) do update set value = excluded.value;
end $$;

create or replace function public.admin_list_versions(p_token text, p_key text)
returns table (version_id bigint, version_value text, version_saved_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.check_admin_token(p_token) then
    raise exception 'Admin unlock has expired. Unlock again.' using errcode = '42501';
  end if;
  return query
    select v.id, v.value, v.saved_at
    from public.site_versions v
    where v.content_key = p_key
    order by v.saved_at desc, v.id desc
    limit 20;
end $$;

create or replace function public.admin_post_message(p_token text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  clean text := trim(coalesce(p_body, ''));
begin
  if not public.check_admin_token(p_token) then
    raise exception 'Admin unlock has expired. Unlock again.' using errcode = '42501';
  end if;
  if char_length(clean) < 1 or char_length(clean) > 2000 then
    raise exception 'Messages must be 1 to 2,000 characters.' using errcode = '22001';
  end if;
  insert into public.admin_messages (user_id, author_name, body)
  values (
    auth.uid(),
    coalesce((select p.display_name from public.profiles p where p.id = auth.uid()), 'Staff'),
    clean
  );
end $$;

revoke execute on function public.check_admin_token(text) from public, anon, authenticated;
revoke execute on function public.admin_save_content(text, text, text) from public, anon;
revoke execute on function public.admin_list_versions(text, text) from public, anon;
revoke execute on function public.admin_post_message(text, text) from public, anon;
grant execute on function public.admin_save_content(text, text, text) to authenticated;
grant execute on function public.admin_list_versions(text, text) to authenticated;
grant execute on function public.admin_post_message(text, text) to authenticated;

-- 6. Profile pictures: public bucket, each person can only change files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars are public" on storage.objects;
create policy "avatars are public" on storage.objects
  for select to anon, authenticated using (bucket_id = 'avatars');

drop policy if exists "users add own avatar" on storage.objects;
create policy "users add own avatar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "users change own avatar" on storage.objects;
create policy "users change own avatar" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "users delete own avatar" on storage.objects;
create policy "users delete own avatar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- To make someone staff, run this in the SQL editor with their sign-in email:
-- update public.profiles set role = 'owner' where id = (select id from auth.users where email = 'you@example.com');
