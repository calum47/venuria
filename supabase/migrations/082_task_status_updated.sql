-- Tasks: "In progress" becomes "Updated" (decided 1 Dec 2026).
-- Tasks here are mostly waiting on someone, not hours of work, so the useful signal is "someone wrote on this".
--   * Status value in_progress is renamed to updated (existing rows move with it).
--   * When anyone other than the assignee writes an update, the task moves to Updated, from any status,
--     Done included (a note on a finished task reopens it). The assignee's own updates never change the status.

alter table public.project_tasks drop constraint if exists project_tasks_status_check;
update public.project_tasks set status = 'updated' where status = 'in_progress';
alter table public.project_tasks
  add constraint project_tasks_status_check
  check (status in ('new', 'updated', 'waiting_vendor', 'waiting_couple', 'done'));

create or replace function public.project_task_updates_flag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update project_tasks
     set status = 'updated'
   where id = new.task_id
     and status <> 'updated'
     and assignee_id is distinct from new.author_id;
  return new;
end;
$$;

drop trigger if exists trg_project_task_updates_flag on public.project_task_updates;
create trigger trg_project_task_updates_flag
  after insert on public.project_task_updates
  for each row execute function public.project_task_updates_flag();
