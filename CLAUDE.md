@AGENTS.md

# Venuria — guide for Claude Code

Wedding and event planning SaaS, built solo by Calum (developer and product owner). Live at venuria.app. Spain first (weddings); corporate events later.

## Stack
- Next.js 16 (App Router; `src/proxy.ts` is the route guard), React 19, TypeScript, Tailwind CSS 4
- Supabase (Postgres, Auth, Storage, RLS); project ref `fuduvzqujpsgasvtoost`
- Konva / react-konva (2D editor), Three.js + R3F/drei (3D, currently hidden in the UI), Zustand (`src/stores/`)
- next-intl (app UI: `en`, `es`, messages in `src/messages/`), Leaflet (maps), jsPDF (PDF export)
- Deployed on Vercel from `main`. Anthropic API is used server-side for PDF reading and RSVP translation (`ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`)

## Commands
- `npm run dev`: local dev server
- `npm run lint`: ESLint
- `npx tsc --noEmit`: typecheck (there is no npm script for it)
- `npm run check:messages`: `en.json` and `es.json` must have identical keys and ICU placeholders, and keys must not contain dots
- `npm run build`: production build

**Before calling any change done:** run typecheck, lint, and `check:messages` if messages changed. Run `build` for changes that touch routing, config or server code.

## Roles (check every feature against all of them)
| Role | Area | Notes |
|---|---|---|
| Admin | `/admin` | Calum. Creates Planner Manager accounts, vendor flags, password resets |
| Planner | `/planner`, `/editor` | Primary editor. Team roles: Manager (one per team = the company), Lead, Member |
| Venue | `/venue` | Venue manager: areas, catalog, stock |
| Rental / Vendor | `/rental` | Rental companies and vendors (flags `is_vendor`, `has_vendor_stock`). Read-only on projects they are added to |
| Couple (client) | `/client` | The couple's own area for their one project (migration 078) |
| Guests | `/rsvp/[token]` | Public, no login. Shared link per project; ES/EN/FR |

The authoritative route to role mapping is `PROTECTED_PREFIXES` in `src/proxy.ts`.

## Code map
- `src/app/`: routes per role, plus `api/` route handlers
- `src/lib/supabase/`: `client.ts` (browser), `server.ts` (server), `admin.ts` (**service role, server only**), `*Queries.ts` per domain, `*Context.ts` per role
- `src/lib/`: domain logic (rsvp*, timetable, dayOf, payments, budget, tasks, guests…). `*Server.ts` files are server-only
- `src/lib/utils/`: geometry, seating, autoArrange
- `src/components/<domain>/`: UI by domain; `ui/` holds shared primitives
- `src/types/db.ts`: database types
- `supabase/migrations/NNN_name.sql`: numbered history (001–083 so far)

## Rules
### Data and security
- RLS is the security boundary. Planner access to project-scoped tables goes through `planner_can_access_project()`. Reuse it; don't write parallel access logic.
- **Known trap:** a STABLE security-definer function in a SELECT policy can't see the row being inserted during `INSERT … RETURNING`. The policy must also accept the creator directly, or every `.insert().select()` fails. Test RLS by impersonating a real user in SQL; typecheck will never catch it.
- Never import `src/lib/supabase/admin.ts` (service role) into client components or anything shipped to the browser.
- Calum allows reading `.env*` when needed. Never print its values in replies or logs, and never commit them.
- Stock quantities are entered by managers in the UI. Never seed stock via SQL.
- Unassigned planners on a Public project are view-only. They must not see or be notified about vendor exchanges, payments or documents.

### Migrations
- Next file = next free number in `supabase/migrations/` (`084_…` after 083). One concern per file, with a header comment saying what and why.
- Write the migration file first. Apply it to the live project (Supabase MCP `apply_migration`) only after Calum has confirmed the change it belongs to. There is no staging database yet, so the live project is production.
- Never drop columns or tables that look unused without asking. Several are kept on purpose (see the header of `083_db_review_fixes.sql`).
- After schema changes, regenerate or update `src/types/db.ts`.

### UI and copy
- Style: "modern minimal romantic", serif headings, slim and not text-heavy. Cut helper text rather than add it. Use the width on large screens (Calum works on 1440p).
- `globals.css`: no dark-mode media query; keep `color-scheme: light`.
- Every user-facing string goes through next-intl, with the same key in `en.json` and `es.json`.
- Languages today: app UI `en`/`es`; guest RSVP page `es`/`en`/`fr`. More languages will come, for the app and the PDF. The PDF follows the app language of the account (Settings).
- Spanish terms (decided by Calum): Planner / Wedding Planner (not planificador), Venue (not espacio/lugar; the guest RSVP page keeps "lugar"), RSVP (feature) and confirmación (link, answers), Distribución automática (Auto-Arrange), Distribución de asientos (Seating plan; couple tab just "Mesas"), asiento (a person's seat) vs silla (physical chair), inventario (the thing) vs existencias (counts), Eliminar (permanent) vs Quitar (take out of a list), justificante de pago (couple upload) vs recibo (document type only), "No se ha podido…", "Algo ha salido mal.". Couple area uses "vosotros" (joint login).
- User-facing release notes: add an entry to `src/lib/changelog.ts` (and `changelogEs.ts`) **in the same commit** as the feature. Read the rules at the top of that file.
- The 2D editor: left-drag on empty canvas pans, Ctrl+drag does marquee select, wheel/pinch zooms. Auto-Arrange only adds furniture; it never moves or removes it.

## How to work with Calum
- **Start every task from the latest `main`:** fetch and check out the newest commit from GitHub first. Never work from an older copy of the repo.
- **Decisions before code.** For anything that changes product behaviour or the data model, list the open questions and confirm before editing. Small, obvious fixes can just be done.
- Product specs and history are in Notion (workspace `361dec6cbdd2800ca86dc292724a8a8d`). The repo and the live Supabase schema are the technical truth; Notion can be stale.
- Git: Calum allows commits and pushes to `main`. Follow the other rules first (decisions before code, no migrations to live without confirmation).
- Write in plain English, short and direct, with bullets or tables. Flag assumptions explicitly.
- At the end of a chunk of work, give a short summary of what changed, what to test, and any migration applied. Notion changelog updates happen once at the end of a session, on request (see the `venuria-wrap-up` skill).
