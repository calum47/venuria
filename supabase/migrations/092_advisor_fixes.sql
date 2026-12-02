-- 092: small fixes from the Supabase security and performance advisors (audit, 2 Dec 2026).
-- Why: inspo_images_cap (087) had no fixed search_path; three foreign keys had no covering index.
-- No data changes.

alter function public.inspo_images_cap() set search_path = public;

create index if not exists guest_stay_dismissals_guest_project_idx on public.guest_stay_dismissals (guest_id, project_id);
create index if not exists inspo_images_uploaded_by_idx on public.inspo_images (uploaded_by);
create index if not exists team_vendor_documents_created_by_idx on public.team_vendor_documents (created_by);
