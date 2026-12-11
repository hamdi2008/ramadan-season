-- Anonymous usage events: no names, no habits, no notes, no emails.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  anon text not null check (char_length(anon) between 8 and 40),
  name text not null check (name in ('visit','setup_start','setup_step','setup_done','sample','home_added','signin','feedback','day','tick')),
  detail text check (char_length(detail) <= 60),
  source text check (char_length(source) <= 60),
  device text check (char_length(device) <= 40)
);
create index if not exists events_at on public.events (at);
alter table public.events enable row level security;
grant insert on public.events to anon, authenticated;
drop policy if exists "anyone can add events" on public.events;
create policy "anyone can add events" on public.events for insert to anon, authenticated with check (true);

-- Who may open the admin page.
create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);
alter table public.admins enable row level security;
grant select on public.admins to authenticated;
drop policy if exists "see own admin row" on public.admins;
create policy "see own admin row" on public.admins for select to authenticated using (user_id = auth.uid());
insert into public.admins (user_id) values ('<your user id from Authentication → Users>') on conflict do nothing;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

grant select on public.events to authenticated;
drop policy if exists "admins read events" on public.events;
create policy "admins read events" on public.events for select to authenticated using (public.is_admin());
grant select on public.feedback to authenticated;
drop policy if exists "admins read feedback" on public.feedback;
create policy "admins read feedback" on public.feedback for select to authenticated using (public.is_admin());

-- Account sign-ups by day, for admins only (no emails returned).
create or replace function public.admin_signups() returns table(day date, n bigint)
language sql stable security definer set search_path = public, auth
as $$ select created_at::date, count(*) from auth.users where public.is_admin() group by 1 order by 1 $$;
revoke all on function public.admin_signups() from public, anon;
grant execute on function public.admin_signups() to authenticated;

-- Admins can clear the counts (for example, test visits before a launch).
grant delete on public.events to authenticated;
create policy "admins delete events" on public.events for delete to authenticated using (public.is_admin());
