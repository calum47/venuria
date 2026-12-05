# Vendors and rental companies (`/rental`)

## Accounts
- `rental_companies.kind`: `rental` (main page Furniture) or `vendor` (main page Stock). Same project access.
- `has_vendor_stock` = "Furniture to rent?": asked at admin creation, changeable in vendor Settings. Only the Furniture page depends on it.
- Admin can add the Vendor role to a Planner login and vice versa: one login with a Planner ⇄ Vendor switcher, shown only when Vendor stock is ticked. Switching a check off only hides things; nothing is deleted.
- A vendor-only login gets its own Stock (planner-style, with prices). A dual-role login shares its planner team's stock (one shared stock). See `docs/stock.md`.
- Vendor Settings: contact details, website, several Instagram handles with one marked main.

## On projects
- A planner adds a vendor explicitly. Vendor projects show only on the vendor side.
- View-only access to materials, the 2D map, and the whole day's timetable and run-down.
- Guests, payments and documents stay hidden, except their own proposals and documents. Vendors never see each other's proposals or prices.
- Project sidebar like the planner's: `VENDOR_PROJECT_SECTIONS` in `src/lib/projectNav.ts` (Overview, Floor plan, Materials, Timetable + Run-down, Documents); `ProjectSidebar side="vendor"`, also a rail in the editor. Overview = status lines.
- Requests, proposals and documents: `docs/payments.md`.
