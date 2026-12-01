-- Budget page and the shared team category list (decisions set 1 Dec 2026, To Do Phase 37).
--
--   * team_categories: one category list per team (Venue, Catering, Hotels, DJ…), shared by
--     vendor categories now and by task tags and budget categories later. Same access as
--     team_vendors: every member of the team manages it, admin manages everything.
--     Every team starts with a default set (existing teams now, new teams by trigger); the
--     names are plain text the team can rename or delete.
--   * team_vendors.category_id: the vendor's category (optional, cleared if the category is
--     deleted). A category of another team is refused.
--   * projects.budget_total: the couple's total budget, set by the planner. Only a reference
--     figure: nothing is blocked or warned when payments go over it.

create table public.team_categories (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index team_categories_team_name_key on public.team_categories (team_id, lower(btrim(name)));

alter table public.team_categories enable row level security;
create policy team_manage_categories on public.team_categories
  for all to authenticated
  using (team_id = (select public.current_team_id()))
  with check (team_id = (select public.current_team_id()));
create policy admin_manage_categories on public.team_categories
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter table public.team_vendors
  add column category_id uuid references public.team_categories(id) on delete set null;
create index team_vendors_category_idx on public.team_vendors (category_id);

create or replace function public.team_vendors_check_category()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.category_id is not null
     and not exists (select 1 from team_categories where id = new.category_id and team_id = new.team_id) then
    raise exception 'Category belongs to another team' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_team_vendors_check_category
  before insert or update of category_id, team_id on public.team_vendors
  for each row execute function public.team_vendors_check_category();

alter table public.projects
  add column budget_total numeric(12, 2) check (budget_total is null or budget_total >= 0);

-- Default categories.
create or replace function public.seed_team_categories(p_team uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into team_categories (team_id, name, sort_order)
  select p_team, d.name, d.ord
    from unnest(array[
      'Venue', 'Catering', 'Photography & Video', 'Florals & Decoration', 'Music & DJ', 'Attire',
      'Hair & Makeup', 'Stationery', 'Transport', 'Hotels', 'Rings', 'Planning', 'Other'
    ]) with ordinality as d(name, ord)
  on conflict do nothing;
$$;

create or replace function public.teams_seed_categories()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform seed_team_categories(new.id);
  return null;
end;
$$;

create trigger trg_teams_seed_categories
  after insert on public.teams
  for each row execute function public.teams_seed_categories();

revoke execute on function public.team_vendors_check_category() from public, anon, authenticated;
revoke execute on function public.seed_team_categories(uuid) from public, anon, authenticated;
revoke execute on function public.teams_seed_categories() from public, anon, authenticated;

select public.seed_team_categories(id) from public.teams;
