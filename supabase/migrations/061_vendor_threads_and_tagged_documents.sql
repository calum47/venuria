-- 061: vendor threads and vendor-tagged documents (planner side; vendors get access in 062).
--
-- 1. The free-text request lines from 060 (0 rows) become THREADS: one per project and vendor and topic
--    (e.g. "Flowers"). Per-line accept/decline is gone: decisions now happen on documents (proposals).
--    Removing a vendor from a project no longer deletes its threads; vendor access (062) will simply require
--    that the vendor is still tagged on the project.
-- 2. project_documents can be tagged to a Venuria vendor (rental_company_id), linked to a thread, marked as
--    shared with that vendor, and (for vendor uploads, 062) carry a decision: pending / accepted /
--    changes_requested, decided by a planner with an optional note.
-- 3. project_thread_notes: the chat between planner team and vendor, append-only. Written only through
--    functions (planner side here, vendor side in 062).
--
-- Rule kept from the design discussion: a vendor will only ever see documents that are tagged to it AND
-- shared with it (062). Nothing in this migration gives any vendor access to anything.
--
-- Applied live 2026-11-28.

-- ── 1. Threads ──────────────────────────────────────────────────────────────
drop trigger if exists project_vendors_drop_lines on public.project_vendors;
drop function if exists public.project_vendors_drop_lines();
drop function if exists public.respond_to_vendor_line(uuid, boolean, text);
drop function if exists public.add_vendor_line(uuid, uuid, text, integer);
drop function if exists public.update_vendor_line(uuid, text, integer);
drop function if exists public.delete_vendor_line(uuid);

drop policy if exists vendor_view_own_project_vendor_lines on public.project_vendor_lines;

alter table public.project_vendor_lines rename to project_vendor_threads;
alter table public.project_vendor_threads rename column description to title;
alter table public.project_vendor_threads
  drop column if exists status,
  drop column if exists reply_note,
  drop column if exists decided_at;
alter index if exists project_vendor_lines_project_idx rename to project_vendor_threads_project_idx;
alter index if exists project_vendor_lines_company_idx rename to project_vendor_threads_company_idx;
alter policy admin_manage_project_vendor_lines on public.project_vendor_threads rename to admin_manage_project_vendor_threads;
alter policy planner_view_project_vendor_lines on public.project_vendor_threads rename to planner_view_project_vendor_threads;

-- ── 2. Documents: tag, thread, share, decision ──────────────────────────────
alter table public.project_documents
  add column if not exists thread_id           uuid references public.project_vendor_threads(id) on delete set null,
  add column if not exists rental_company_id   uuid references public.rental_companies(id) on delete set null,
  add column if not exists shared_with_vendor  boolean not null default false,
  add column if not exists uploaded_by_vendor  boolean not null default false,
  add column if not exists status              text check (status in ('pending', 'accepted', 'changes_requested')),
  add column if not exists decided_by          uuid references public.planners(id) on delete set null,
  add column if not exists decided_at          timestamptz,
  add column if not exists decision_note       text check (decision_note is null or char_length(decision_note) <= 500);

alter table public.project_documents
  add constraint project_documents_share_needs_vendor check (not shared_with_vendor or rental_company_id is not null);

create index if not exists project_documents_thread_idx on public.project_documents (thread_id) where thread_id is not null;
create index if not exists project_documents_company_idx on public.project_documents (rental_company_id) where rental_company_id is not null;

-- Keeps tags consistent whoever writes the row:
--  * a new version inherits thread / vendor / share from the previous version of its document;
--  * a thread decides the vendor (and must belong to the same project);
--  * a Venuria vendor's name is the vendor name shown in the list;
--  * no vendor, nothing shared.
create or replace function public.project_documents_vendor_consistency()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  prev public.project_documents;
  th public.project_vendor_threads;
  cname text;
begin
  if tg_op = 'INSERT' and new.version > 1 then
    select * into prev from public.project_documents d
     where d.version_group_id = new.version_group_id and d.version < new.version
     order by d.version desc limit 1;
    if found then
      new.thread_id := prev.thread_id;
      new.rental_company_id := prev.rental_company_id;
      new.shared_with_vendor := prev.shared_with_vendor;
      if new.vendor_name is null then new.vendor_name := prev.vendor_name; end if;
    end if;
  end if;

  if new.thread_id is not null then
    select * into th from public.project_vendor_threads t where t.id = new.thread_id;
    if th.id is null or th.project_id <> new.project_id then
      raise exception 'That request belongs to another project' using errcode = '23514';
    end if;
    new.rental_company_id := th.rental_company_id;
  end if;

  if new.rental_company_id is not null then
    select rc.name into cname from public.rental_companies rc where rc.id = new.rental_company_id;
    if cname is not null then new.vendor_name := cname; end if;
  else
    new.shared_with_vendor := false;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_project_documents_vendor_consistency on public.project_documents;
create trigger trg_project_documents_vendor_consistency
  before insert or update on public.project_documents
  for each row execute function public.project_documents_vendor_consistency();
revoke execute on function public.project_documents_vendor_consistency() from public, anon, authenticated;

-- ── 3. Notes (append-only chat per thread) ──────────────────────────────────
create table if not exists public.project_thread_notes (
  id          uuid primary key default gen_random_uuid(),
  thread_id   uuid not null references public.project_vendor_threads(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  side        text not null check (side in ('planner', 'vendor')),
  kind        text not null default 'note' check (kind in ('note', 'decision')),
  decision    text check (decision in ('accepted', 'changes_requested')),
  author_user uuid references auth.users(id) on delete set null,
  author_name text not null check (char_length(author_name) between 1 and 120),
  body        text not null default '' check (char_length(body) <= 1000 and (kind = 'decision' or char_length(btrim(body)) > 0)),
  document_id uuid references public.project_documents(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists project_thread_notes_thread_idx on public.project_thread_notes (thread_id, created_at);
create index if not exists project_thread_notes_project_idx on public.project_thread_notes (project_id);

alter table public.project_thread_notes enable row level security;

create policy admin_manage_project_thread_notes on public.project_thread_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy planner_view_project_thread_notes on public.project_thread_notes
  for select to authenticated using (public.planner_can_view_project(project_id));

-- ── Planner functions ───────────────────────────────────────────────────────
create or replace function public.add_vendor_thread(p_project uuid, p_company uuid, p_title text, p_quantity integer)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  d text := btrim(coalesce(p_title, ''));
  new_id uuid;
begin
  if not public.planner_can_access_project(p_project) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if d = '' or char_length(d) > 300 or (p_quantity is not null and (p_quantity < 1 or p_quantity > 100000)) then
    raise exception 'Invalid request' using errcode = '22023';
  end if;
  if not exists (select 1 from public.rental_companies rc where rc.id = p_company and rc.is_vendor) then
    raise exception 'That company is not a vendor' using errcode = '42501';
  end if;
  if (select count(*) from public.project_vendor_threads t where t.project_id = p_project and t.rental_company_id = p_company) >= 50 then
    raise exception 'Too many requests for this vendor' using errcode = '54000';
  end if;

  insert into public.project_vendors (project_id, rental_company_id, added_by)
    select p_project, p_company, (select pl.id from public.planners pl where pl.user_id = auth.uid() limit 1)
  on conflict do nothing;

  insert into public.project_vendor_threads (project_id, rental_company_id, title, quantity, created_by)
    values (p_project, p_company, d, p_quantity, (select pl.id from public.planners pl where pl.user_id = auth.uid() limit 1))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.update_vendor_thread(p_thread uuid, p_title text, p_quantity integer)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  d text := btrim(coalesce(p_title, ''));
  pid uuid;
begin
  select t.project_id into pid from public.project_vendor_threads t where t.id = p_thread;
  if pid is null or not public.planner_can_access_project(pid) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if d = '' or char_length(d) > 300 or (p_quantity is not null and (p_quantity < 1 or p_quantity > 100000)) then
    raise exception 'Invalid request' using errcode = '22023';
  end if;
  update public.project_vendor_threads set title = d, quantity = p_quantity, updated_at = now() where id = p_thread;
end;
$$;

-- Deleting a thread deletes its notes; documents stay (thread link cleared) but keep their vendor tag.
create or replace function public.delete_vendor_thread(p_thread uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  pid uuid;
begin
  select t.project_id into pid from public.project_vendor_threads t where t.id = p_thread;
  if pid is null or not public.planner_can_access_project(pid) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  delete from public.project_vendor_threads where id = p_thread;
end;
$$;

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
  return new_id;
end;
$$;

-- A planner answers a vendor's proposal / contract draft (latest version only): accept, or ask for changes.
create or replace function public.decide_document(p_doc uuid, p_decision text, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  doc public.project_documents;
  note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  me uuid;
  who text;
begin
  select * into doc from public.project_documents d where d.id = p_doc;
  if doc.id is null or not public.planner_can_access_project(doc.project_id) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('accepted', 'changes_requested') then
    raise exception 'Invalid decision' using errcode = '22023';
  end if;
  if not doc.uploaded_by_vendor or doc.kind not in ('quote', 'contract_draft') or doc.status is null then
    raise exception 'This document cannot be answered' using errcode = '22023';
  end if;
  if exists (select 1 from public.project_documents d where d.version_group_id = doc.version_group_id and d.version > doc.version) then
    raise exception 'Only the latest version can be answered' using errcode = '22023';
  end if;

  select pl.id, coalesce(nullif(btrim(pl.name), ''), 'Planner') into me, who
    from public.planners pl where pl.user_id = auth.uid() limit 1;

  update public.project_documents
     set status = p_decision, decided_by = me, decided_at = now(), decision_note = note
   where id = p_doc;

  if doc.thread_id is not null then
    insert into public.project_thread_notes (thread_id, project_id, side, kind, decision, author_user, author_name, body, document_id)
      values (doc.thread_id, doc.project_id, 'planner', 'decision', p_decision, auth.uid(), left(coalesce(who, 'Planner'), 120), coalesce(note, ''), doc.id);
  end if;
end;
$$;

-- ── Privileges ──────────────────────────────────────────────────────────────
revoke execute on function public.add_vendor_thread(uuid, uuid, text, integer) from public, anon;
revoke execute on function public.update_vendor_thread(uuid, text, integer)    from public, anon;
revoke execute on function public.delete_vendor_thread(uuid)                   from public, anon;
revoke execute on function public.add_thread_note(uuid, text)                  from public, anon;
revoke execute on function public.decide_document(uuid, text, text)            from public, anon;
grant execute on function public.add_vendor_thread(uuid, uuid, text, integer)  to authenticated, service_role;
grant execute on function public.update_vendor_thread(uuid, text, integer)     to authenticated, service_role;
grant execute on function public.delete_vendor_thread(uuid)                    to authenticated, service_role;
grant execute on function public.add_thread_note(uuid, text)                   to authenticated, service_role;
grant execute on function public.decide_document(uuid, text, text)            to authenticated, service_role;
