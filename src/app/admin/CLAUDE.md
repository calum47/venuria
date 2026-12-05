# Admin (`/admin`, Calum)

- Creates Planner Manager accounts, venues, rental/vendor companies; adds Vendor role to Planner logins and vice versa; per-vendor "Vendor" tag and "Vendor stock" switch.
- Resets a password to a temporary one he types. Password policy: 8+ chars, one upper-case letter, one number, one special character. "Require current password" is on.
- Layout: Home dashboard (only what can be read now, no Vercel token), side menu for create/manage, top bar Home | Venues | RSVP Lookups.
- Venues page = venues with **no venue manager**; admin edits their areas (plans, restricted zones). Admin loses edit access once a manager is linked (still listed and deletable). No venue stock for admin.
- RSVP dietary prefill lookups are logged for the admin only (`rsvp_prefill_log`).

## Deletes (always confirmed; checks are app logic in `deleteActions.ts`, FKs are SET NULL)
- Planner with projects, alone on team: tick "also delete their projects" (off = blocked); the team of one goes too unless a vendor company uses it. Not alone: projects move to the team Manager. Manager with other planners: blocked.
- Venue used by projects: blocked, list projects with owners. Venue with a manager: allowed, tick to also delete the manager login.
- Vendor/rental company on projects: blocked, list projects. Venue/company delete also blocked while its catalog items are placed on plans or in table-setting templates.
