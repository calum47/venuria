# Planner area (`/planner`)

## Teams and roles
- Admin creates Planner Manager accounts. One Manager = one company = one team; a Manager can't create more teams.
- **Manager:** runs the team (invites, removes, roles, team name, currency, PDF look). **Lead:** runs projects. **Member:** works on assigned projects.
- Removing a member moves them to a new team of one. Nothing is deleted.
- Company name = official trading name; team name = free text. Both edited under Settings → team.

## Project access
- Access to project-scoped tables goes through `planner_can_access_project()` (see `supabase/CLAUDE.md`).
- New projects default to Public. The creator is auto-assigned; a project always has at least one assignee. A creator later removed loses access.
- "Mine" = assigned projects. "Team projects" = Public projects, plus others' Private ones for the Manager only. Private = assignees + Manager.
- **Unassigned planner on a Public project = view-only:** no Payments & Documents, no vendor requests, notes or exchanges, no bell notifications for them.
- The planner side shows only own-team projects.

## Layout and navigation
- Project sidebar sections: `src/lib/projectNav.ts`. Overview replaces the old hub and keeps its section list with quick details.
- Top bar: project switcher, Home / Tasks / Vendors / Stock, search (Ctrl+K), account menu. Settings and Sign out live in the top-right profile menu.
- Don't duplicate navigation the sidebar already gives. Keep "← Home" / "← Vendors" back links on drill-down pages.
- Home: weddings list left (one column, by wedding date, Mine/Team groups), Needs attention above Upcoming payments on the right; phones show attention and payments first.
- Vendors directory: list + detail (`?v=`, defaults to first); phones get the list only and rows open `/planner/vendors/[id]`.
- Look: `.theme-pro` on the planner layout (Playfair Display titles, original mauve colours, soft rectangles). Calum rejected other palettes, sans titles and dark menus: don't re-propose.
- "Last project" returns to the last page used in the last project (stored on the account).
- Onboarding: the "Getting started" role card is the only onboarding (state in user_metadata `getting_started`; a done step never unticks). Help tips: `src/components/ui/InfoTip.tsx`, `Tips` messages. The old guided tour was deleted.

## Projects
- Titled by the couple's names. Can be deleted. Each project has a time zone, ideally from its venue.
- Area capacity is a people limit: seated (dinner, ceremony) vs standing (cocktail, dancing).
- Project activity shows only other team members' changes, never your own.
- Vendor website links live on vendor pages (`vendor_links`, several per vendor); "Couples see it" shows them on the couple Home of every wedding that vendor is on.

## Tasks and budget
- Status "In progress" is called **Updated**. An update from anyone other than the assignee moves the task to Updated from any status; the assignee's own replies change nothing.
- The task board's horizontal scroll is fine.

See also: `docs/guests.md`, `docs/timetable.md`, `docs/payments.md`, `docs/stock.md`, `docs/pdf-export.md`.
