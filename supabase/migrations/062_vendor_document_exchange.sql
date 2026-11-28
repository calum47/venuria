-- 062: vendors can see and answer in the document exchange (planner side was 061).
--
-- A vendor login can see ONLY:
--   * request threads of its own company, on projects where it is still tagged (project_vendors);
--   * notes of those threads;
--   * documents tagged to its company AND shared with it (shared_with_vendor), on those projects.
-- Everything else (other vendors, private planner files, guests, payments) stays invisible.
--
-- Vendors never write tables directly: uploads register through vendor_register_document, notes through
-- vendor_add_note. They cannot delete or edit anything. The storage bucket gets two vendor policies:
-- read the files of documents shared with them, and upload new files into the folder of a project they
-- are tagged on (the file must then be registered by the function, which checks the uploader).
--
-- Seen state (document_opened, thread_seen) keeps the bells honest: a vendor document stays in the
-- planner's bell until that planner opened it or answered it; new notes stay until the thread is opened.
--
-- Applied live 2026-11-28.

-- ── Read policies ───────────────────────────────────────────────────────────
create policy vendor_view_shared_project_documents on public.project_documents
  for select to authenticated
  using (
    shared_with_vendor
    and rental_company_id is not null
    and rental_company_id = public.current_rental_company_id()
    and public.vendor_can_view_project(project_id)
  );

create policy vendor_view_own_project_vendor_threads on public.project_vendor_threads
  for select to authenticated
  using (
    rental_company_id = public.current_rental_company_id()
    and public.vendor_can_view_project(project_id)
  );

create policy vendor_view_own_project_thread_notes on public.project_thread_notes
  for select to authenticated
  using (
    public.vendor_can_view_project(project_id)
    and exists (
      select 1 from public.project_vendor_threads t
       where t.id = project_thread_notes.thread_id
         and t.rental_company_id = public.current_rental_company_id()
    )
  );

-- ── Storage helpers + policies ──────────────────────────────────────────────
create or replace function public.vendor_can_read_document_path(p_path text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.project_documents d
     where d.storage_path = p_path
       and d.shared_with_vendor
       and d.rental_company_id is not null
       and d.rental_company_id = public.current_rental_company_id()
       and public.vendor_can_view_project(d.project_id)
  );
$$;

-- Path must be {team_id}/{project_id}/{file} for a project this vendor is tagged on.
create or replace function public.vendor_can_upload_path(p_path text)
returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare
  pid uuid;
  tid uuid;
begin
  if p_path is null or array_length(string_to_array(p_path, '/'), 1) <> 3 then return false; end if;
  if split_part(p_path, '/', 2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  pid := split_part(p_path, '/', 2)::uuid;
  if not public.vendor_can_view_project(pid) then return false; end if;
  select p.team_id into tid from public.projects p where p.id = pid;
  return tid is not null and split_part(p_path, '/', 1) = tid::text;
end;
$$;

create policy vendor_read_shared_document_objects on storage.objects
  for select to authenticated
  using (bucket_id = 'project-documents' and public.vendor_can_read_document_path(name));

create policy vendor_upload_project_document_objects on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-documents' and public.vendor_can_upload_path(name));

-- ── Seen state ──────────────────────────────────────────────────────────────
create table if not exists public.document_opened (
  user_id     uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.project_documents(id) on delete cascade,
  opened_at   timestamptz not null default now(),
  primary key (user_id, document_id)
);
create table if not exists public.thread_seen (
  user_id   uuid not null references auth.users(id) on delete cascade,
  thread_id uuid not null references public.project_vendor_threads(id) on delete cascade,
  seen_at   timestamptz not null default now(),
  primary key (user_id, thread_id)
);
alter table public.document_opened enable row level security;
alter table public.thread_seen enable row level security;
create policy view_own_document_opened on public.document_opened for select to authenticated using (user_id = auth.uid());
create policy view_own_thread_seen on public.thread_seen for select to authenticated using (user_id = auth.uid());

create or replace function public.mark_document_opened(p_doc uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare d public.project_documents;
begin
  select * into d from public.project_documents x where x.id = p_doc;
  if d.id is null then return; end if;
  if public.planner_can_view_project(d.project_id)
     or (d.shared_with_vendor and d.rental_company_id = public.current_rental_company_id() and public.vendor_can_view_project(d.project_id)) then
    insert into public.document_opened (user_id, document_id) values (auth.uid(), p_doc)
      on conflict (user_id, document_id) do update set opened_at = now();
  end if;
end;
$$;

create or replace function public.mark_thread_seen(p_thread uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t public.project_vendor_threads;
begin
  select * into t from public.project_vendor_threads x where x.id = p_thread;
  if t.id is null then return; end if;
  if public.planner_can_view_project(t.project_id)
     or (t.rental_company_id = public.current_rental_company_id() and public.vendor_can_view_project(t.project_id)) then
    insert into public.thread_seen (user_id, thread_id) values (auth.uid(), p_thread)
      on conflict (user_id, thread_id) do update set seen_at = now();
  end if;
end;
$$;

-- Planner notes also mark the thread as seen by the writer.
create or replace function public.add_thread_note(p_thread uuid, p_body text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  b text := btrim(coalesce(p_body, ''));
  pid uuid;
  who text;
  new_id uuid;
begin
  select t.project_id into pid from public.project_vendor_threads t where t.id = p_thread;
  if pid is null or not public.planner_can_access_project(pid) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if b = '' or char_length(b) > 1000 then
    raise exception 'Invalid note' using errcode = '22023';
  end if;
  select coalesce(nullif(btrim(pl.name), ''), 'Planner') into who from public.planners pl where pl.user_id = auth.uid() limit 1;
  insert into public.project_thread_notes (thread_id, project_id, side, kind, author_user, author_name, body)
    values (p_thread, pid, 'planner', 'note', auth.uid(), left(coalesce(who, 'Planner'), 120), b)
  returning id into new_id;
  insert into public.thread_seen (user_id, thread_id) values (auth.uid(), p_thread)
    on conflict (user_id, thread_id) do update set seen_at = now();
  return new_id;
end;
$$;

-- ── Vendor functions ────────────────────────────────────────────────────────
create or replace function public.vendor_add_note(p_thread uuid, p_body text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  b text := btrim(coalesce(p_body, ''));
  t public.project_vendor_threads;
  co uuid := public.current_rental_company_id();
  who text;
  new_id uuid;
begin
  select * into t from public.project_vendor_threads x where x.id = p_thread;
  if t.id is null or co is null or t.rental_company_id <> co or not public.vendor_can_view_project(t.project_id) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if b = '' or char_length(b) > 1000 then
    raise exception 'Invalid note' using errcode = '22023';
  end if;
  select left(rc.name, 120) into who from public.rental_companies rc where rc.id = co;
  insert into public.project_thread_notes (thread_id, project_id, side, kind, author_user, author_name, body)
    values (p_thread, t.project_id, 'vendor', 'note', auth.uid(), coalesce(nullif(who, ''), 'Vendor'), b)
  returning id into new_id;
  insert into public.thread_seen (user_id, thread_id) values (auth.uid(), p_thread)
    on conflict (user_id, thread_id) do update set seen_at = now();
  return new_id;
end;
$$;

-- Registers a file the vendor has just uploaded (new document, or the next version of its own document).
create or replace function public.vendor_register_document(
  p_project uuid, p_thread uuid, p_kind text, p_label text, p_path text, p_size bigint, p_group uuid
) returns uuid language plpgsql security definer set search_path to 'public', 'storage' as $$
declare
  co uuid := public.current_rental_company_id();
  lbl text := btrim(coalesce(p_label, ''));
  tid uuid;
  prev public.project_documents;
  th public.project_vendor_threads;
  new_id uuid;
  new_group uuid;
  new_version integer := 1;
  kind_ text := p_kind;
  thread_ uuid := p_thread;
begin
  if co is null or not public.vendor_can_view_project(p_project) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if p_size is null or p_size <= 0 or p_size > 10485760 then
    raise exception 'Invalid file' using errcode = '22023';
  end if;
  if (select count(*) from public.project_documents d where d.project_id = p_project and d.rental_company_id = co and d.uploaded_by_vendor) >= 200 then
    raise exception 'Too many documents' using errcode = '54000';
  end if;

  select p.team_id into tid from public.projects p where p.id = p_project;
  if tid is null
     or array_length(string_to_array(p_path, '/'), 1) <> 3
     or split_part(p_path, '/', 1) <> tid::text
     or split_part(p_path, '/', 2) <> p_project::text then
    raise exception 'Invalid file' using errcode = '22023';
  end if;
  -- The object must exist and have been uploaded by this very login (so a vendor can never register a
  -- planner's private file as its own).
  if not exists (select 1 from storage.objects o where o.bucket_id = 'project-documents' and o.name = p_path and o.owner_id = auth.uid()::text) then
    raise exception 'Invalid file' using errcode = '22023';
  end if;

  if p_group is not null then
    select * into prev from public.project_documents d where d.version_group_id = p_group order by d.version desc limit 1;
    if prev.id is null or prev.project_id <> p_project or prev.rental_company_id is distinct from co
       or not prev.uploaded_by_vendor or not prev.shared_with_vendor then
      raise exception 'Not allowed on this project' using errcode = '42501';
    end if;
    new_group := p_group;
    new_version := prev.version + 1;
    kind_ := prev.kind;
    lbl := prev.label;
    thread_ := prev.thread_id;
  else
    if kind_ is null or kind_ not in ('quote', 'contract_draft', 'invoice', 'other') then
      raise exception 'Invalid type' using errcode = '22023';
    end if;
    if lbl = '' or char_length(lbl) > 150 then
      raise exception 'Invalid name' using errcode = '22023';
    end if;
    new_group := gen_random_uuid();
    if thread_ is not null then
      select * into th from public.project_vendor_threads x where x.id = thread_;
      if th.id is null or th.project_id <> p_project or th.rental_company_id <> co then
        raise exception 'Not allowed on this project' using errcode = '42501';
      end if;
    end if;
  end if;

  insert into public.project_documents
    (project_id, kind, label, storage_path, size_bytes, uploaded_by, version_group_id, version,
     thread_id, rental_company_id, shared_with_vendor, uploaded_by_vendor, status)
  values
    (p_project, kind_, lbl, p_path, p_size, auth.uid(), new_group, new_version,
     thread_, co, true, true, case when kind_ in ('quote', 'contract_draft') then 'pending' end)
  returning id into new_id;
  return new_id;
end;
$$;

-- ── Privileges ──────────────────────────────────────────────────────────────
revoke execute on function public.vendor_can_read_document_path(text) from public, anon;
revoke execute on function public.vendor_can_upload_path(text)        from public, anon;
revoke execute on function public.mark_document_opened(uuid)         from public, anon;
revoke execute on function public.mark_thread_seen(uuid)             from public, anon;
revoke execute on function public.add_thread_note(uuid, text)        from public, anon;
revoke execute on function public.vendor_add_note(uuid, text)        from public, anon;
revoke execute on function public.vendor_register_document(uuid, uuid, text, text, text, bigint, uuid) from public, anon;
grant execute on function public.vendor_can_read_document_path(text) to authenticated, service_role;
grant execute on function public.vendor_can_upload_path(text)        to authenticated, service_role;
grant execute on function public.mark_document_opened(uuid)         to authenticated, service_role;
grant execute on function public.mark_thread_seen(uuid)             to authenticated, service_role;
grant execute on function public.add_thread_note(uuid, text)        to authenticated, service_role;
grant execute on function public.vendor_add_note(uuid, text)        to authenticated, service_role;
grant execute on function public.vendor_register_document(uuid, uuid, text, text, text, bigint, uuid) to authenticated, service_role;
