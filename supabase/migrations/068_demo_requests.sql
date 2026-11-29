-- 068: demo requests sent from the public landing page form.
-- HISTORY ONLY once applied live; do not re-run.
--
-- Only the server route /api/demo-request writes here (service role). RLS is on with no policy for anon or
-- authenticated users, so nobody can read or write this table from the browser; Admin can read and mark handled.

create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  role text not null check (role in ('planner', 'venue', 'rental', 'other')),
  company text check (company is null or char_length(company) <= 160),
  message text check (message is null or char_length(message) <= 2000),
  locale text check (locale is null or char_length(locale) <= 8),
  handled boolean not null default false
);

alter table public.demo_requests enable row level security;

drop policy if exists admin_read_demo_requests on public.demo_requests;
create policy admin_read_demo_requests on public.demo_requests
  for select to authenticated using (public.is_admin());

drop policy if exists admin_update_demo_requests on public.demo_requests;
create policy admin_update_demo_requests on public.demo_requests
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
