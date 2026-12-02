-- 091: Vendor library (planner Vendors page).
-- * team_vendor_documents: standard files saved per team vendor (Payment Details, Dossier…), kept in the
--   private `project-documents` bucket under {team_id}/library/{vendor_id}/{uuid}.{ext}. Saved from a project
--   document ("Link to Vendor"), then copied into projects on request, or automatically (auto_add) into
--   projects the vendor is added to after auto_since. Only Managers and Leads can read or change them;
--   Members get nothing. The bucket's existing policies deny the "library" path to everyone, so the files are
--   read and copied by server code only.
-- * team_vendor_links(): every (vendor, project) pair the caller can see, from project_vendors, payments,
--   timetable blocks/participants and project staff, with the time the vendor was linked. SECURITY INVOKER,
--   so RLS limits it to the caller's own team and visible projects.
-- Applied live 2026-12-02.

create table public.team_vendor_documents (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams(id) on delete cascade,
  vendor_id    uuid not null references public.team_vendors(id) on delete cascade,
  label        text not null check (char_length(btrim(label)) between 1 and 120),
  kind         text not null default 'other'
               check (kind in ('contract_draft', 'signed_contract', 'quote', 'invoice', 'insurance_permit', 'other')),
  storage_path text not null unique,
  size_bytes   bigint not null check (size_bytes > 0),
  auto_add     boolean not null default false,
  auto_since   timestamptz,
  created_by   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = team_id::text and split_part(storage_path, '/', 2) = 'library')
);
create unique index team_vendor_documents_name_key on public.team_vendor_documents (vendor_id, lower(btrim(label)));
create index team_vendor_documents_team_idx on public.team_vendor_documents (team_id);

alter table public.team_vendor_documents enable row level security;

-- The team id is compared on the row itself, so INSERT … RETURNING works.
create policy lead_manage_vendor_documents on public.team_vendor_documents
  for all to authenticated
  using (team_id = public.current_team_id() and public.current_planner_role() in ('manager', 'lead'))
  with check (team_id = public.current_team_id() and public.current_planner_role() in ('manager', 'lead'));
create policy admin_manage_vendor_documents on public.team_vendor_documents
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- A vendor belongs to a project when it is a project vendor, on a payment, in the timetable or on the staff
-- list. linked_at = when the vendor was added (project vendors) or else when the project was created.
create or replace function public.team_vendor_links()
returns table (vendor_id uuid, project_id uuid, linked_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with src as (
    select tv.id as vendor_id, pv.project_id, pv.added_at as added_at
      from team_vendors tv join project_vendors pv on pv.rental_company_id = tv.rental_company_id
    union all select vendor_id, project_id, null from project_payments where vendor_id is not null
    union all select vendor_id, project_id, null from timetable_blocks where vendor_id is not null
    union all select vendor_id, project_id, null from timetable_participants where vendor_id is not null
    union all select vendor_id, project_id, null from project_staff where vendor_id is not null
  )
  select s.vendor_id, s.project_id, coalesce(min(s.added_at), p.created_at) as linked_at
    from src s join projects p on p.id = s.project_id
   group by s.vendor_id, s.project_id, p.created_at;
$$;
revoke execute on function public.team_vendor_links() from public, anon;
grant execute on function public.team_vendor_links() to authenticated;
