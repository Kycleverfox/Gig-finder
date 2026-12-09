-- Gig Finder: database setup
-- Run this whole file once in Supabase: Dashboard -> SQL Editor -> New query -> Run.

create table if not exists public.venues (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  city           text not null default '',
  type           text not null default 'Club'
                 check (type in ('Club', 'Bar', 'Festival', 'Event', 'Other')),
  link           text not null default '',
  status         text not null default 'To contact'
                 check (status in ('To contact', 'Contacted', 'Replied', 'Booked')),
  notes          text not null default '',
  follow_up_date date,
  created_at     timestamptz not null default now()
);

create index if not exists venues_follow_up_date_idx on public.venues (follow_up_date);

-- Row Level Security: turned on, with rules that let the app read and write.
alter table public.venues enable row level security;

-- The app has no login, so it talks to Supabase as the "anon" role.
-- These rules let it read, add, edit and delete rows.
-- NOTE: anyone who has your project URL and anon key can do the same.
-- Keep the app's address private, or add Supabase Auth later and
-- change "anon" to "authenticated" below.
drop policy if exists "Allow read"   on public.venues;
drop policy if exists "Allow insert" on public.venues;
drop policy if exists "Allow update" on public.venues;
drop policy if exists "Allow delete" on public.venues;

create policy "Allow read"   on public.venues for select to anon using (true);
create policy "Allow insert" on public.venues for insert to anon with check (true);
create policy "Allow update" on public.venues for update to anon using (true) with check (true);
create policy "Allow delete" on public.venues for delete to anon using (true);

grant select, insert, update, delete on public.venues to anon;
