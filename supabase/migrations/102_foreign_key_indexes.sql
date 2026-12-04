-- 102: cover the three foreign keys Supabase's performance advisor lists as unindexed (Dec 2026).
-- Why: deleting a guest or a user has to scan these tables without an index. All three tables are small today,
-- so this is cheap now and avoids slow deletes later. Indexes only; no data or behaviour changes.

create index if not exists guest_stay_dismissals_guest_project_idx on public.guest_stay_dismissals (guest_id, project_id);
create index if not exists inspo_images_uploaded_by_idx on public.inspo_images (uploaded_by);
create index if not exists team_vendor_documents_created_by_idx on public.team_vendor_documents (created_by);
