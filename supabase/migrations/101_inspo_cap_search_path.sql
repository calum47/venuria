-- 101: pin the search_path of the inspo board's 100-picture cap trigger function.
-- Why: Supabase's security advisor flags inspo_images_cap (087) as "role mutable search_path". Every other function
-- pins it; this one was missed. Same body as 087, only `set search_path = public` is added.

create or replace function public.inspo_images_cap()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.inspo_images where project_id = new.project_id) >= 100 then
    raise exception 'The inspo board is full (100 pictures)' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
