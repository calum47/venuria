# Team stock and vendor stock

## Team stock (planner side; formerly "My stock")
- Managers and Leads add and edit products (with a selling price). Members only add sales (quantity + wedding) and read stock without cost, price or profit.
- Cost is a weighted average labelled "Avg". Negative stock is allowed. Using items on a wedding = a Sale.
- "Orders" are supplier orders, not reservations. The project Overview lists the project's Team stock orders with an "Add order" form.
- The "One-off order (not saved)" field stays as it is.
- Never seed stock via SQL; quantities are entered in the UI.

## Vendor stock and reservations
- A vendor-only company gets a team with no planners as its stock team (`rental_companies.team_id`); a dual-role login shares its planner team's stock. RLS: `stock_team_id()` / `stock_role()`.
- Reservations by date (`stock_reservations` + lines), including manual holds for outside clients. Furniture and reusable items count on overlapping dates; consumables count until "Mark as used" turns them into sales. Availability tab. No invoice generation.
- Project sourcing dates: `project_item_sources.out_date` / `back_date`.
