@AGENTS.md

# Venuria — guide for Claude Code

Wedding and event planning SaaS, built solo by Calum (developer and product owner). Live at venuria.app. Spain first (weddings); corporate events later.

This file is read on every task, so it stays short. Area rules live in folder `CLAUDE.md` files (loaded when you work in that folder) and in `docs/` (read when the index below sends you there).

## Stack
- Next.js 16 (App Router; `src/proxy.ts` is the route guard), React 19, TypeScript, Tailwind CSS 4
- Supabase (Postgres, Auth, Storage, RLS); project ref `fuduvzqujpsgasvtoost`
- Konva / react-konva (2D editor), Three.js (3D, hidden in the UI), Zustand (`src/stores/`)
- next-intl (`src/messages/`), Leaflet (maps), jsPDF (PDF export)
- Vercel (project `venuria`) deploys from `main`. Anthropic API server-side only (PDF reading, RSVP translation)

## Commands
- `npm run dev`, `npm run lint`, `npx tsc --noEmit` (typecheck, no npm script), `npm run check:messages`, `npm run build`
- **Before calling a change done:** typecheck + lint, `check:messages` if messages changed, `build` if routing, config or server code changed.

## Account types
| Role | Area | Notes |
|---|---|---|
| Admin | `/admin` | Calum |
| Planner | `/planner`, `/editor` | Primary editor. Team roles Manager / Lead / Member |
| Venue | `/venue` | Venue managers: areas, catalog |
| Rental / Vendor | `/rental` | Rental companies and vendors. View-only on projects they are added to |
| Couple (client) | `/client` | The couple's area for their one project |
| Guests | `/rsvp/[token]` | Public, no login |

Authoritative route → role map: `PROTECTED_PREFIXES` in `src/proxy.ts`. Check every feature against all roles.

## Rules that apply everywhere
- RLS is the security boundary. Never import `src/lib/supabase/admin.ts` (service role) into anything shipped to the browser.
- `.env*` may be read when needed; never print or commit its values.
- Never seed stock via SQL. Never drop tables/columns that look unused without asking.
- Every user-facing string goes through next-intl, same key in `en.json` and `es.json` (`src/messages/CLAUDE.md`).
- App UI: `en`, `es` (French and more later). Guest RSVP page: `es`, `en`, `fr`. The PDF follows the account's app language.
- Style: "modern minimal romantic", serif headings, slim, cut helper text. Use the width on large screens (Calum works on 1440p).
- User-facing release notes: entry in `src/lib/changelog.ts` + `changelogEs.ts` **in the same commit** as the feature (rules at the top of `changelog.ts`).
- Spanish terms: see `src/messages/CLAUDE.md`. Couple area uses "vosotros".

## How to work with Calum
- **Start from the latest `main`** (fetch first).
- **Decisions before code** for anything that changes product behaviour or the data model. Small, obvious fixes can just be done. Don't build anything in `docs/open-questions.md` without asking.
- **Pushes:** Calum allows commits and pushes to `main`. One push per request, to either a branch or `main` as he says, never both (Vercel would build the same commit twice). Don't push while he is still reviewing.
- Migrations: write the file, Calum applies it (`supabase/CLAUDE.md`).
- Notion (workspace `361dec6cbdd2800ca86dc292724a8a8d`) holds specs and history; the repo and live schema are the technical truth. If a rule here conflicts with Notion or the code, ask.
- Write plain English, short, bullets or tables. Flag assumptions. End a chunk of work with: what changed, what to test, migrations to apply. Notion wrap-up only on request (`venuria-wrap-up` skill).

## Index: working on X → read Y
| Working on | Read |
|---|---|
| Planner area, projects, hub, team, Settings | `src/app/planner/CLAUDE.md` |
| Plan Editor (2D canvas, areas, Auto-Arrange, ceremony chairs) | `src/components/canvas/CLAUDE.md` (also loaded from `src/app/editor/`) |
| Vendors and rental companies (`/rental`) | `src/app/rental/CLAUDE.md` |
| Venue managers | `src/app/venue/CLAUDE.md` |
| Couple area | `src/app/client/CLAUDE.md` |
| Admin | `src/app/admin/CLAUDE.md` |
| Guest RSVP page, day-of view | `src/app/rsvp/CLAUDE.md` |
| Copy, translations, Spanish terms | `src/messages/CLAUDE.md` |
| Migrations, RLS | `supabase/CLAUDE.md` |
| Main tables and how they link | `docs/data-model.md` |
| Guest list, import, companions, To review | `docs/guests.md` |
| Timetable, Run-down, Live Day | `docs/timetable.md` |
| Payments, documents, vendor proposals | `docs/payments.md` |
| Team stock, vendor stock, reservations | `docs/stock.md` |
| PDF export | `docs/pdf-export.md` |
| Undecided things (don't build) | `docs/open-questions.md` |

## Code map
- `src/app/`: routes per role, plus `api/` route handlers
- `src/lib/supabase/`: `client.ts` (browser), `server.ts`, `admin.ts` (**service role, server only**), `*Queries.ts`, `*Context.ts`
- `src/lib/`: domain logic; `*Server.ts` files are server-only. `src/lib/utils/`: geometry, seating, autoArrange
- `src/components/<domain>/`: UI by domain; `ui/` shared primitives. `src/types/db.ts`: database types
- `supabase/migrations/NNN_name.sql`: numbered history
