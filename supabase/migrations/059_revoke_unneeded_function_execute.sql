-- 059_revoke_unneeded_function_execute.sql
-- Applied to live Supabase on 2026-11-28 via MCP; this file is history only (do not re-run).
-- Scope: only functions NOT referenced by any RLS policy, so no policy can start failing for anon.
-- Not touched on purpose: is_admin, current_*, planner_can_access_project, planner_can_view_project,
-- client_project_permission — they are used inside policies that apply to `public` (includes anon).

-- Manager-only RPCs: already refuse callers without auth.uid(), but anon has no reason to reach them.
revoke execute on function public.remove_team_member(uuid)         from public, anon;
revoke execute on function public.set_team_member_role(uuid, text) from public, anon;

-- Planner access check: the app calls it as a signed-in user only.
revoke execute on function public.planner_project_access(uuid)     from public, anon;

-- Only called from inside the SECURITY DEFINER log_* trigger functions (they run as the owner)
-- and not from the app, so signed-in users do not need it either.
revoke execute on function public.activity_actor_name(uuid)        from public, anon, authenticated;

-- Re-state the grants that must remain (idempotent).
grant execute on function public.remove_team_member(uuid)          to authenticated, service_role;
grant execute on function public.set_team_member_role(uuid, text)  to authenticated, service_role;
grant execute on function public.planner_project_access(uuid)      to authenticated, service_role;
grant execute on function public.activity_actor_name(uuid)         to service_role;
