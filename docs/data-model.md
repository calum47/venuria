# Data model (main tables)

Map only. The live schema and `supabase/migrations/` are the truth; row types are in `src/types/db.ts`.

| Area | Tables |
|---|---|
| Accounts | `admins`, `planners`, `teams`, `team_invites`, `venue_managers`, `rental_managers`, `couple_accounts`, `clients`, `user_preferences`, `user_last_page` |
| Venues and catalog | `venues`, `rooms` (areas; `floor_polygon`, `obstacles`, capacity, `photo_url`), `catalog_items` (`owner_type` venue/rental), `catalog_item_stock` |
| Vendors | `rental_companies` (`kind` rental/vendor, `has_vendor_stock`, `team_id` = stock team), `team_vendors` (team directory, `colour`), `vendor_links`, `team_vendor_documents`, `project_vendors`, `project_team_vendors` (hand link), `project_vendor_lines` (free-text requests), `project_item_sources` (who supplies what, out/back dates) |
| Projects | `projects`, `project_assignees`, `project_activity`, `project_visits`, `project_days` (timetable days), `project_links` (legacy, kept) |
| Plan Editor | `layout_objects`, `project_zones`, `project_room_settings`, `project_area_uses`, `project_item_reuse`, `table_setting_templates` (+ `_items`) |
| Guests and RSVP | `guests` (`rsvp_status` = main event), `guest_families`, `guest_links`, `guest_rsvp_versions`, `guest_stays`, `project_rsvp` (page settings), `project_rsvp_days` + `guest_day_answers` + `guest_day_exclusions` (per-event), `project_rsvp_events` (day-by-day programme), `project_rsvp_hotels`, `project_rsvp_photos`, `rsvp_prefill_log` |
| Timetable | `timetable_blocks`, `timetable_participants`, `timetable_shifts` (Live Day), `project_staff` |
| Money and files | `project_payments`, `project_documents`, `user_payment_labels` |
| Tasks | `project_tasks`, `project_task_updates`, `project_task_categories`, `team_categories` |
| Stock | `stock_items`, `stock_groups`, `stock_purchases`, `stock_sales`, `stock_adjustments`, `stock_orders`, `stock_price_history`, `stock_reservations` + `stock_reservation_lines` |
| Other | `inspo_images`, `demo_requests`, seen markers (`task_seen`, `thread_seen`, `couple_change_seen`, `notification_payment_seen`, `document_opened`) |

Key functions: `planner_can_access_project()`, `team_vendor_links()`, `stock_team_id()`, `stock_role()`, `stock_held_between()`, `use_stock_reservation()`.
