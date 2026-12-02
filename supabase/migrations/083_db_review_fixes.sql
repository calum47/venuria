-- 083: database review (2 Dec 2026). Safe fixes only: nothing is dropped and no data changes.
--
-- Reviewed and kept on purpose (written by functions/triggers or planned, even though no screen reads them yet):
--   hotspots, catalog_items.model_url / price_per_unit, venue-hotspots bucket  -> planned 360° / 3D tour
--   stock_adjustments, stock_price_history                                     -> stock history, kept for later
--   projects.guest_count, catalog_items.image_url, project_rsvp.dress_code     -> kept (decision 2 Dec 2026)
--   guests.rsvp_consent_at                                                     -> consent record (data protection)
--   rsvp_events (RLS on, no policies)                                          -> only the RSVP security-definer functions touch it

-- 1. Indexes behind foreign keys (Supabase advisor "unindexed foreign keys"): faster deletes and joins.
create index if not exists couple_accounts_created_by_fk_idx on public.couple_accounts (created_by);
create index if not exists document_opened_document_id_fk_idx on public.document_opened (document_id);
create index if not exists guest_links_guest_a_project_id_fk_idx on public.guest_links (guest_a, project_id);
create index if not exists guest_links_guest_b_project_id_fk_idx on public.guest_links (guest_b, project_id);
create index if not exists guest_rsvp_versions_entered_by_guest_id_project_id_fk_idx on public.guest_rsvp_versions (entered_by_guest_id, project_id);
create index if not exists guest_rsvp_versions_guest_id_project_id_fk_idx on public.guest_rsvp_versions (guest_id, project_id);
create index if not exists guest_stays_guest_id_project_id_fk_idx on public.guest_stays (guest_id, project_id);
create index if not exists guests_family_id_project_id_fk_idx on public.guests (family_id, project_id);
create index if not exists guests_seat_dismissed_by_fk_idx on public.guests (seat_dismissed_by);
create index if not exists layout_objects_catalog_item_id_fk_idx on public.layout_objects (catalog_item_id);
create index if not exists notification_payment_seen_payment_id_fk_idx on public.notification_payment_seen (payment_id);
create index if not exists planners_user_id_fk_idx on public.planners (user_id);
create index if not exists project_assignees_assigned_by_fk_idx on public.project_assignees (assigned_by);
create index if not exists project_documents_decided_by_fk_idx on public.project_documents (decided_by);
create index if not exists project_documents_payment_id_project_id_fk_idx on public.project_documents (payment_id, project_id);
create index if not exists project_documents_uploaded_by_fk_idx on public.project_documents (uploaded_by);
create index if not exists project_item_sources_catalog_item_id_fk_idx on public.project_item_sources (catalog_item_id);
create index if not exists project_payments_created_by_fk_idx on public.project_payments (created_by);
create index if not exists project_room_settings_room_id_fk_idx on public.project_room_settings (room_id);
create index if not exists project_task_updates_author_id_fk_idx on public.project_task_updates (author_id);
create index if not exists project_tasks_created_by_fk_idx on public.project_tasks (created_by);
create index if not exists project_thread_notes_author_user_fk_idx on public.project_thread_notes (author_user);
create index if not exists project_thread_notes_document_id_fk_idx on public.project_thread_notes (document_id);
create index if not exists project_vendor_threads_created_by_fk_idx on public.project_vendor_threads (created_by);
create index if not exists project_vendors_added_by_fk_idx on public.project_vendors (added_by);
create index if not exists project_visits_project_id_fk_idx on public.project_visits (project_id);
create index if not exists project_zones_room_id_fk_idx on public.project_zones (room_id);
create index if not exists projects_room_id_fk_idx on public.projects (room_id);
create index if not exists rental_managers_user_id_fk_idx on public.rental_managers (user_id);
create index if not exists rsvp_prefill_log_guest_id_fk_idx on public.rsvp_prefill_log (guest_id);
create index if not exists stock_groups_team_id_fk_idx on public.stock_groups (team_id);
create index if not exists stock_orders_item_id_fk_idx on public.stock_orders (item_id);
create index if not exists stock_orders_project_id_fk_idx on public.stock_orders (project_id);
create index if not exists stock_purchases_project_id_fk_idx on public.stock_purchases (project_id);
create index if not exists stock_sales_project_id_fk_idx on public.stock_sales (project_id);
create index if not exists table_setting_template_items_catalog_item_id_fk_idx on public.table_setting_template_items (catalog_item_id);
create index if not exists team_invites_created_by_planner_id_fk_idx on public.team_invites (created_by_planner_id);
create index if not exists team_invites_used_by_planner_id_fk_idx on public.team_invites (used_by_planner_id);
create index if not exists team_vendors_rental_company_id_fk_idx on public.team_vendors (rental_company_id);
create index if not exists thread_seen_thread_id_fk_idx on public.thread_seen (thread_id);
create index if not exists timetable_blocks_created_by_fk_idx on public.timetable_blocks (created_by);
create index if not exists timetable_blocks_day_id_project_id_fk_idx on public.timetable_blocks (day_id, project_id);
create index if not exists timetable_shifts_created_by_fk_idx on public.timetable_shifts (created_by);
create index if not exists timetable_shifts_day_id_project_id_fk_idx on public.timetable_shifts (day_id, project_id);

-- 2. RLS: work out auth.uid() once per query instead of once per row (advisor "auth RLS initplan"). Same rules.
alter policy view_own_document_opened on public.document_opened using (user_id = (select auth.uid()));
alter policy view_own_thread_seen on public.thread_seen using (user_id = (select auth.uid()));
alter policy vendor_view_own_project_vendors on public.project_vendors using (
  exists (select 1 from public.rental_managers rm where rm.user_id = (select auth.uid()) and rm.rental_company_id = project_vendors.rental_company_id)
);

-- 3. Trigger functions are not meant to be called over the API.
revoke execute on function public.log_timetable_shift_activity() from anon, authenticated, public;
revoke execute on function public.project_task_updates_flag() from anon, authenticated, public;

-- 4. Say why rsvp_events has RLS on and no policies (advisor "RLS enabled, no policy").
comment on table public.rsvp_events is
  'RSVP link lookups and creations, for rate limiting. RLS on with no policies on purpose: only rsvp_gate, rsvp_seat_gate and rsvp_submit_v2 (security definer) read or write it.';
