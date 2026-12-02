-- 092: daily cap on AI calls per login (audit, 2 Dec 2026).
-- Why: the routes that call the Anthropic API (guest import, payment and document reading, diet count, RSVP
-- translation) spend Venuria's credit. They now require a planner (or vendor, for document reading), and this caps
-- each login at 100 AI calls per day (Madrid time), counted across all of those routes.
-- src/lib/aiGuard.ts calls ai_use_take() before every AI call; until this migration is applied it skips the cap.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  kind    text not null check (char_length(kind) between 1 and 40),
  calls   integer not null default 0 check (calls >= 0),
  primary key (user_id, day, kind)
);

-- Only ai_use_take() (security definer) and the service role touch this table.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

create or replace function public.ai_use_take(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user  uuid := auth.uid();
  v_day   date := (now() at time zone 'Europe/Madrid')::date;
  v_used  integer;
  c_limit constant integer := 100;  -- keep in step with AI_DAILY_LIMIT in src/lib/aiGuard.ts
begin
  if v_user is null then
    return false;
  end if;
  -- Serialise one login's calls so two parallel requests cannot both slip under the limit.
  perform pg_advisory_xact_lock(hashtext('ai_use_take:' || v_user::text));
  select coalesce(sum(calls), 0) into v_used from public.ai_usage where user_id = v_user and day = v_day;
  if v_used >= c_limit then
    return false;
  end if;
  insert into public.ai_usage (user_id, day, kind, calls)
  values (v_user, v_day, left(coalesce(nullif(btrim(p_kind), ''), 'other'), 40), 1)
  on conflict (user_id, day, kind) do update set calls = public.ai_usage.calls + 1;
  return true;
end;
$$;

revoke execute on function public.ai_use_take(text) from public, anon;
grant execute on function public.ai_use_take(text) to authenticated;
