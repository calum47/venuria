# Payments, documents, vendor requests and proposals

Hidden from view-only (unassigned) planners: no access, no notifications. Vendors see only their own.

## Payments
- Grouped by vendor. "Mark paid" on each row; Edit, Attach receipt, couple visibility and Delete in a ⋯ menu.
- Add/edit in a side panel. The month calendar grid stays.
- Any planner with access can edit; changes are logged in project activity.
- Bell reminders: from one week before a pending due date, then daily once overdue. In-app only (bell).
- **Fill from PDF:** AI reads vendor, amount and due date into the normal form for review; several instalments become ticked rows. The file uploads on choose and is deleted if cancelled; attaches as an Invoice by default. Works on planner and vendor sides. AI routes are server-side and planners-only (vendors may use document reading); no daily usage cap.

## Documents
- Types: Contract draft, Signed contract, Quote / proposal, Invoice, Insurance / permit, Other. Receipt is for payments only.
- "Update" adds a new version and keeps the old ones. Only new versions are logged.
- Files a planner uploads and tags to a vendor stay private unless shared. The couple sees a file only when its eye is on.

## Vendor requests
- The planner chooses which vendor supplies rented items. Availability = stock minus what is committed on other projects (see `docs/stock.md`).
- The vendor accepts, denies or accepts a smaller amount, and sees requested counts in the summary.
- Free-text request lines ("12 centrepieces, white roses"): any vendor on the project can receive them; editing an answered line resets it to pending. They are evolving into per-vendor threads in "Contracts & other documents".

## Proposals
- A new proposal is a new version on top; all versions kept.
- Buttons: **Accept** and **Request changes**, each with notes. No Decline button yet (open question).
- Collapsible notes thread visible to both sides. The planner decides on the couple's behalf.
