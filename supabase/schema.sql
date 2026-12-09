-- Gig Finder: database setup
-- Run this whole file once (it is safe to run again) in Supabase: Dashboard -> SQL Editor -> New query -> Run.

create table if not exists public.venues (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid()
                 references auth.users (id) on delete cascade,
  name           text not null,
  city           text not null default '',
  type           text not null default 'Club'
                 check (type in ('Club', 'Bar', 'Festival', 'Event', 'Other')),
  link           text not null default '',
  email          text not null default '',
  status         text not null default 'To contact'
                 check (status in ('To contact', 'Contacted', 'Replied', 'Booked')),
  notes          text not null default '',
  follow_up_date date,
  created_at     timestamptz not null default now()
);

-- Added later: contact email. (Only matters if you ran an older version of this file.)
alter table public.venues add column if not exists email text not null default '';

create index if not exists venues_follow_up_date_idx on public.venues (follow_up_date);

-- Each row belongs to the logged-in user who created it.
-- (This line only matters if you ran an older version of this file.)
alter table public.venues
  add column if not exists user_id uuid default auth.uid()
  references auth.users (id) on delete cascade;

create index if not exists venues_user_id_idx on public.venues (user_id);

-- Row Level Security: only a logged-in user can see, add, edit or delete
-- their own rows. Visitors who aren't logged in see nothing.
alter table public.venues enable row level security;

-- Remove the open, no-login rules from the earlier version of this file.
drop policy if exists "Allow read"   on public.venues;
drop policy if exists "Allow insert" on public.venues;
drop policy if exists "Allow update" on public.venues;
drop policy if exists "Allow delete" on public.venues;
revoke all on public.venues from anon;

drop policy if exists "Own rows: read"   on public.venues;
drop policy if exists "Own rows: insert" on public.venues;
drop policy if exists "Own rows: update" on public.venues;
drop policy if exists "Own rows: delete" on public.venues;

create policy "Own rows: read" on public.venues
  for select to authenticated using (user_id = auth.uid());
create policy "Own rows: insert" on public.venues
  for insert to authenticated with check (user_id = auth.uid());
create policy "Own rows: update" on public.venues
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Own rows: delete" on public.venues
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.venues to authenticated;

-- ---------------------------------------------------------------------------
-- Settings: your email template (one row per user).
create table if not exists public.settings (
  user_id        uuid primary key default auth.uid()
                 references auth.users (id) on delete cascade,
  email_subject  text not null default '',
  email_body     text not null default '',
  follow_up_days integer not null default 7 check (follow_up_days between 1 and 90),
  updated_at     timestamptz not null default now()
);

alter table public.settings enable row level security;

drop policy if exists "Own settings: read"   on public.settings;
drop policy if exists "Own settings: insert" on public.settings;
drop policy if exists "Own settings: update" on public.settings;

create policy "Own settings: read" on public.settings
  for select to authenticated using (user_id = auth.uid());
create policy "Own settings: insert" on public.settings
  for insert to authenticated with check (user_id = auth.uid());
create policy "Own settings: update" on public.settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update on public.settings to authenticated;

-- ---------------------------------------------------------------------------
-- Email templates: as many as you like (e.g. club night, festivals, support slot).
create table if not exists public.email_templates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid()
             references auth.users (id) on delete cascade,
  name       text not null,
  subject    text not null default '',
  body       text not null default '',
  position   integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists email_templates_user_id_idx on public.email_templates (user_id);

alter table public.email_templates enable row level security;

drop policy if exists "Own templates: read"   on public.email_templates;
drop policy if exists "Own templates: insert" on public.email_templates;
drop policy if exists "Own templates: update" on public.email_templates;
drop policy if exists "Own templates: delete" on public.email_templates;

create policy "Own templates: read" on public.email_templates
  for select to authenticated using (user_id = auth.uid());
create policy "Own templates: insert" on public.email_templates
  for insert to authenticated with check (user_id = auth.uid());
create policy "Own templates: update" on public.email_templates
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Own templates: delete" on public.email_templates
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.email_templates to authenticated;
