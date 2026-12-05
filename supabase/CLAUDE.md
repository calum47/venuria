# Migrations and RLS

## Migrations
- Next file = next free number in `supabase/migrations/` (check `ls`; numbers can be taken by work on other branches). One concern per file, with a header comment saying what and why.
- Write the file first. It goes to the live project (production; there is no staging) only after Calum has confirmed the change.
- Supabase MCP approval prompts don't reach Calum from project threads: give him a SQL file to paste in the SQL Editor (put it in the project files), and verify afterwards with `list_migrations` or a query. SQL-editor runs don't show in migration history.
- Code should tolerate a migration not yet applied where practical (e.g. treat a query error as "no data").
- Never drop columns or tables that look unused without asking. Several are kept on purpose (see the header of `083_db_review_fixes.sql`; also `projects.timetable_lane_order`, `project_links`).
- After schema changes, update `src/types/db.ts`.
- Never seed stock via SQL.

## RLS
- RLS is the security boundary. Planner access to project-scoped tables goes through `planner_can_access_project()`. Reuse it; don't write parallel access logic. Stock RLS uses `stock_team_id()` / `stock_role()`.
- **Known trap:** a STABLE security-definer function in a SELECT policy can't see the row being inserted during `INSERT … RETURNING`. The policy must also accept the creator directly, or every `.insert().select()` fails.
- Test RLS by impersonating a real user in SQL inside a transaction that rolls back; typecheck never catches it. Cover: assigned planner read/write, other team blocked, view-only unassigned planner.
- Unassigned planners on a Public project must not see or be notified about vendor exchanges, payments or documents.
