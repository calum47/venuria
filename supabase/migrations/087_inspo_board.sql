-- Inspo / mood board: one picture board per project (decisions set 2 Dec 2026).
--
-- What: table `inspo_images` plus the private bucket `inspo-board`.
-- Why: planners and the couple collect inspiration pictures in one place; the pictures are shown
-- as a gallery, not as file names.
--
-- Access:
--   * Planners: read with planner_can_view_project (an unassigned planner on a Public project can
--     view), add/delete with planner_can_access_project (same split as the other project tables).
--   * The couple has no row access (same model as migration 078): their pages run on the server with
--     the service role, scoped to their one project, and sign the picture URLs there. The couple
--     sees every picture; vendors and guests see none.
-- Files: JPEG only (the browser resizes every upload to a JPEG), 10 MB per object, enforced by the
-- bucket. Path {team_id}/{project_id}/{uuid}.jpg. At most 100 pictures per project (trigger).

create table public.inspo_images (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects(id) on delete cascade,
  storage_path       text not null unique,
  size_bytes         integer not null check (size_bytes > 0),
  uploaded_by        uuid references auth.users(id) on delete set null default auth.uid(),
  uploaded_by_couple boolean not null default false,
  created_at         timestamptz not null default now(),
  check (split_part(storage_path, '/', 2) = project_id::text)
);
create index inspo_images_project_idx on public.inspo_images (project_id, created_at);

alter table public.inspo_images enable row level security;

create policy planner_view_inspo_images on public.inspo_images
  for select to authenticated using (public.planner_can_view_project(project_id));
create policy planner_add_inspo_images on public.inspo_images
  for insert to authenticated with check (public.planner_can_access_project(project_id));
create policy planner_delete_inspo_images on public.inspo_images
  for delete to authenticated using (public.planner_can_access_project(project_id));

create or replace function public.inspo_images_cap()
returns trigger
language plpgsql
as $$
begin
  if (select count(*) from public.inspo_images where project_id = new.project_id) >= 100 then
    raise exception 'The inspo board is full (100 pictures)' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger inspo_images_cap before insert on public.inspo_images
  for each row execute function public.inspo_images_cap();

-- ── Private storage bucket ──────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inspo-board', 'inspo-board', false, 10485760, array['image/jpeg']);

-- The CASE guards the uuid cast so a malformed path is denied instead of raising an error.
create policy planner_view_inspo_objects on storage.objects
  for select to authenticated
  using (
    bucket_id = 'inspo-board'
    and case
      when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then public.planner_can_view_project(((storage.foldername(name))[2])::uuid)
      else false
    end
  );
create policy planner_add_inspo_objects on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'inspo-board'
    and case
      when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then public.planner_can_access_project(((storage.foldername(name))[2])::uuid)
      else false
    end
  );
create policy planner_delete_inspo_objects on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'inspo-board'
    and case
      when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then public.planner_can_access_project(((storage.foldername(name))[2])::uuid)
      else false
    end
  );
