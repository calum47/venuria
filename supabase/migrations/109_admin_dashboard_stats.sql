-- 109: one read-only function for the Admin Home dashboard.
-- Why: Calum (5 Dec 2026) wants an overview of how the site is doing (database size, storage, usage counts).
-- Database size and storage per bucket can't be read through PostgREST, and admin RLS doesn't cover every table,
-- so a SECURITY DEFINER function returns only aggregate numbers (no names, no row data) and refuses non-admins.

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'buckets', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', b.bucket_id, 'files', b.files, 'bytes', b.bytes) order by b.bytes desc)
      from (
        select bucket_id, count(*) as files, coalesce(sum((metadata->>'size')::bigint), 0) as bytes
        from storage.objects group by bucket_id
      ) b
    ), '[]'::jsonb),
    'planners', (select count(*) from planners),
    'teams', (select count(*) from teams),
    'venues', (select count(*) from venues),
    'venues_unassigned', (select count(*) from venues v where not exists (select 1 from venue_managers m where m.venue_id = v.id)),
    'companies', (select count(*) from rental_companies),
    'couples', (select count(*) from couple_accounts),
    'projects', (select count(*) from projects),
    'projects_new_30d', (select count(*) from projects where created_at > now() - interval '30 days'),
    'events_next_30d', (select count(*) from projects where event_date between current_date and current_date + 30),
    'guests', (select count(*) from guests),
    'rsvp_7d', (select count(*) from guests where rsvp_at > now() - interval '7 days'),
    'users', (select count(*) from auth.users),
    'active_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days')
  ) into result;

  return result;
end;
$$;

revoke execute on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;
