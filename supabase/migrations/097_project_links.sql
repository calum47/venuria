-- 097: website links per project (Overview > Links), each optionally shared with the couple and
-- optionally holding a password for that site (asked for by Calum, 4 Dec 2026).
--
-- Passwords are NEVER stored in plain text here. The app encrypts them on the server (AES-256-GCM,
-- key in the LINK_SECRET_KEY env var, never in the database) and stores only the result in
-- `password_cipher`. So a database dump, the SQL editor, a backup or a future RLS mistake shows only
-- ciphertext. Decryption happens server-side, one link at a time, when someone presses "show" or "copy".
-- password_cipher is null = the site needs no password.
--
-- Access:
--   * Planners with edit access to the project (planner_can_access_project). Unassigned planners on a
--     Public project (view-only) see nothing, like payments and documents.
--   * The couple has no row access (migration 078 model): their pages run on the server with the service
--     role, scoped to their one project and to rows with shared_with_couple = true.
--   * Vendors and guests: none.
-- The policies only call planner_can_access_project(project_id), which reads `projects`, not this table,
-- so INSERT ... RETURNING works.

create table public.project_links (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects (id) on delete cascade,
  label              text not null check (char_length(btrim(label)) between 1 and 120),
  url                text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  shared_with_couple boolean not null default false,
  password_cipher    text check (password_cipher is null or password_cipher like 'v1:%'),
  position           integer not null default 0,
  created_by         uuid references auth.users (id) on delete set null default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index project_links_project_idx on public.project_links (project_id, position, created_at);
create index project_links_created_by_idx on public.project_links (created_by);

create trigger project_links_updated_at before update on public.project_links
  for each row execute function public.update_updated_at();

alter table public.project_links enable row level security;

create policy planner_view_project_links on public.project_links
  for select to authenticated using (public.planner_can_access_project(project_id));
create policy planner_insert_project_links on public.project_links
  for insert to authenticated with check (public.planner_can_access_project(project_id));
create policy planner_update_project_links on public.project_links
  for update to authenticated
  using (public.planner_can_access_project(project_id))
  with check (public.planner_can_access_project(project_id));
create policy planner_delete_project_links on public.project_links
  for delete to authenticated using (public.planner_can_access_project(project_id));
