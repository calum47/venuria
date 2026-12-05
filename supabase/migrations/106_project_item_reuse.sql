-- 106: areas that share the same pieces of an item on a project (Furniture summary).
-- Why: Calum (5 Dec 2026) — Ceremony chairs are usually carried to Dinner, so summing every area doubles the chairs to
-- source. Per item, the planner ticks the areas whose pieces are the same ones moved around. The project then needs
-- the largest count among the ticked areas plus the counts of the unticked areas. One row per ticked area; fewer than
-- two ticked areas changes nothing. Table-setting demand (plates, glasses…) is unchanged. Written only from the
-- Furniture page; inserts don't use RETURNING.

create table if not exists public.project_item_reuse (
  project_id      uuid not null references public.projects(id) on delete cascade,
  catalog_item_id uuid not null references public.catalog_items(id) on delete cascade,
  room_id         uuid not null references public.rooms(id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (project_id, catalog_item_id, room_id)
);
create index if not exists project_item_reuse_catalog_item_id_fk_idx on public.project_item_reuse (catalog_item_id);
create index if not exists project_item_reuse_room_id_fk_idx on public.project_item_reuse (room_id);

alter table public.project_item_reuse enable row level security;

create policy admin_manage_project_item_reuse on public.project_item_reuse
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Anyone who can see the project's plan sees the counts the same way.
create policy planner_view_project_item_reuse on public.project_item_reuse
  for select to authenticated using (public.planner_can_view_project(project_id));

create policy vendor_view_project_item_reuse on public.project_item_reuse
  for select to authenticated using (public.vendor_can_view_project(project_id));

-- Only planners with edit access tick or untick (view-only planners on a Public project cannot).
create policy planner_insert_project_item_reuse on public.project_item_reuse
  for insert to authenticated with check (public.planner_can_access_project(project_id));

create policy planner_delete_project_item_reuse on public.project_item_reuse
  for delete to authenticated using (public.planner_can_access_project(project_id));
