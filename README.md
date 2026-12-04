# Venuria

Wedding and event planning app: venue floor plans, seating, guests and RSVP, timetable, payments and documents for
planners, venues, vendors and couples. Live at [venuria.app](https://venuria.app).

Stack: Next.js (App Router), React, TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Storage, RLS), next-intl
(EN/ES), deployed on Vercel from `main`.

## Run locally

```bash
npm ci
npm run dev
```

Needs a `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
(server only), optionally `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` for the AI reading features, and `LINK_SECRET_KEY`
(32 random bytes as base64, `openssl rand -base64 32`) to save website passwords on project links. Never change it once set:
saved passwords become unreadable. Never commit it.

## Checks

```bash
npx tsc --noEmit          # typecheck
npm run lint              # ESLint
npm run check:messages    # en.json and es.json have the same keys
npm run build             # production build
```

The first three also run in GitHub Actions on every push and pull request.

## Where things are

- `src/app/`: routes per role (`/planner`, `/editor`, `/venue`, `/rental`, `/client`, `/admin`, public `/rsvp/[token]`) and `api/` routes
- `src/proxy.ts`: the route guard (which role may open which area)
- `src/lib/supabase/`: browser, server and service-role clients, queries per domain
- `supabase/migrations/`: numbered database history; RLS is the security boundary

Working rules for contributors (and Claude Code) are in [CLAUDE.md](CLAUDE.md).
