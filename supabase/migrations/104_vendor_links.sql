-- 104: links on a vendor's page (Vendors > vendor), asked for by Calum on 5 Dec 2026.
-- Replaces Overview > Links (097, project_links): a website with a password, e.g. a photographer's private
-- price or gallery page, belongs to the vendor who gave it. A vendor can have several links.
--
-- Same rules as 097:
--   * password is plain text (Calum's choice, 4 Dec 2026), null = the site needs no password. The app sends it
--     to the browser only on Show / Copy.
--   * shared_with_couple: the couples of every wedding this vendor is on (team_vendor_links()) see the link on
--     their Home. The couple has no row access (078 model): their page reads it with the service role.
--
-- Access: the planner team that owns the vendor (like team_vendors itself), and the admin.
-- Kept in its own table, not on team_vendors, because vendor accounts can read the team_vendors rows used on
-- their weddings' timetables (048 vendor_view_used_team_vendors), and must not see other vendors' passwords.
-- The policies read team_vendors, not this table, so INSERT ... RETURNING works.
--
-- project_links (097) is left as it is: its rows are not tied to a vendor, so they can't be moved automatically.
-- The app no longer shows it. Don't drop it without asking Calum.

create table public.vendor_links (
  id                 uuid primary key default gen_random_uuid(),
  vendor_id          uuid not null references public.team_vendors (id) on delete cascade,
  label              text not null check (char_length(btrim(label)) between 1 and 120),
  url                text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  shared_with_couple boolean not null default false,
  password           text check (password is null or char_length(password) between 1 and 500),
  position           integer not null default 0,
  created_by         uuid references auth.users (id) on delete set null default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index vendor_links_vendor_idx on public.vendor_links (vendor_id, position, created_at);
create index vendor_links_created_by_idx on public.vendor_links (created_by);

create trigger vendor_links_updated_at before update on public.vendor_links
  for each row execute function public.update_updated_at();

alter table public.vendor_links enable row level security;

create policy team_manage_vendor_links on public.vendor_links
  for all to authenticated
  using (exists (select 1 from public.team_vendors tv where tv.id = vendor_id and tv.team_id = public.current_team_id()))
  with check (exists (select 1 from public.team_vendors tv where tv.id = vendor_id and tv.team_id = public.current_team_id()));
create policy admin_manage_vendor_links on public.vendor_links
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- The couple's Home (service role) finds the vendors on its wedding with team_vendor_links(). Say so explicitly
-- rather than rely on Supabase's default grants.
grant execute on function public.team_vendor_links() to service_role;
