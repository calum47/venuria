-- 084: Bride / Groom marker on a guest (like VIP).
-- Why: the planner wants to mark who the couple are. At most TWO guests per project can carry the marker in total,
-- so a same-sex couple can both be "bride" or both "groom". Enforced here as well as in the UI.

alter table public.guests
  add column if not exists couple_role text check (couple_role in ('bride', 'groom'));

create or replace function public.guests_limit_couple_role()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.couple_role is not null
     and (select count(*) from public.guests g
           where g.project_id = new.project_id and g.couple_role is not null and g.id <> new.id) >= 2 then
    raise exception 'A project can have at most two guests marked Bride or Groom' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists guests_limit_couple_role on public.guests;
create trigger guests_limit_couple_role
  before insert or update of couple_role, project_id on public.guests
  for each row execute function public.guests_limit_couple_role();
