-- Vendor category "Planning" is now "Planner & Designer" (2 Dec 2026).
--
-- Category names are plain text per team, so this changes (a) the default list for new teams and
-- (b) existing teams that still have the untouched "Planning" category. A team that already has
-- a "Planner & Designer" category, or renamed "Planning" to something else, is left alone.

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
      'Hair & Makeup', 'Stationery', 'Transport', 'Hotels', 'Rings', 'Planner & Designer', 'Other'
    ]) with ordinality as d(name, ord)
  on conflict do nothing;
$$;

update public.team_categories c
   set name = 'Planner & Designer'
 where c.name = 'Planning'
   and not exists (
     select 1 from public.team_categories o
      where o.team_id = c.team_id and lower(btrim(o.name)) = 'planner & designer'
   );
