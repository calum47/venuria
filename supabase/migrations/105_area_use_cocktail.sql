-- 105: add "cocktail" to the uses an area can have on a project (project_area_uses, migration 096).
-- Why: Calum (5 Dec 2026) wants a Cocktail option next to Ceremony, Dinner, Lunch and Welcome in the Plan Editor's area
-- picker. The use is a check constraint, so the new value needs the constraint widened. Nothing else changes: same table,
-- same policies, one row per project and use.

alter table public.project_area_uses drop constraint if exists project_area_uses_use_check;
alter table public.project_area_uses
  add constraint project_area_uses_use_check check (use in ('ceremony', 'cocktail', 'dinner', 'lunch', 'welcome'));
