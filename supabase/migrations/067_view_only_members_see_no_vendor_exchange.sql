-- 067: people who can only VIEW a Public project (team Members not assigned to it) must not see the vendor exchange,
-- the vendor list, or payment / document activity. HISTORY ONLY once applied live; do not re-run.
--
-- Before: planner_can_view_project (assigned OR any team member on a Public project) let them read requests,
-- vendor notes (so the bell announced "2 new notes from <vendor>") and the activity-log lines about payments and
-- documents. The UI already hid these for view-only members, but the database did not.
--
-- planner_can_access_project = assigned, team Manager, or Lead on a Public project (the people who can edit).

-- 1. Requests, notes and the vendor list: editors only.
drop policy if exists planner_view_project_thread_notes on public.project_thread_notes;
create policy planner_view_project_thread_notes on public.project_thread_notes
  for select to authenticated
  using (public.planner_can_access_project(project_id));

drop policy if exists planner_view_project_vendor_threads on public.project_vendor_threads;
create policy planner_view_project_vendor_threads on public.project_vendor_threads
  for select to authenticated
  using (public.planner_can_access_project(project_id));

drop policy if exists planner_view_project_vendors on public.project_vendors;
create policy planner_view_project_vendors on public.project_vendors
  for select to authenticated
  using (public.planner_can_access_project(project_id));

-- 2. Activity log: view-only members keep layout / guest / seating / timetable lines, but not payments or documents
--    (Payments & Documents are hidden from them everywhere else).
drop policy if exists planner_read_accessible_project_activity on public.project_activity;
create policy planner_read_accessible_project_activity on public.project_activity
  for select to authenticated
  using (
    public.planner_can_access_project(project_id)
    or (public.planner_can_view_project(project_id) and entity not in ('payment', 'document'))
  );

-- 3. "Seen" markers: only people who can read the item may mark it.
create or replace function public.mark_document_opened(p_doc uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare d public.project_documents;
begin
  select * into d from public.project_documents x where x.id = p_doc;
  if d.id is null then return; end if;
  if public.planner_can_access_project(d.project_id)
     or (d.shared_with_vendor and d.rental_company_id = public.current_rental_company_id() and public.vendor_can_view_project(d.project_id)) then
    insert into public.document_opened (user_id, document_id) values (auth.uid(), p_doc)
      on conflict (user_id, document_id) do update set opened_at = now();
  end if;
end;
$function$;

create or replace function public.mark_thread_seen(p_thread uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare t public.project_vendor_threads;
begin
  select * into t from public.project_vendor_threads x where x.id = p_thread;
  if t.id is null then return; end if;
  if public.planner_can_access_project(t.project_id)
     or (t.rental_company_id = public.current_rental_company_id() and public.vendor_can_view_project(t.project_id)) then
    insert into public.thread_seen (user_id, thread_id) values (auth.uid(), p_thread)
      on conflict (user_id, thread_id) do update set seen_at = now();
  end if;
end;
$function$;
