-- 103: remove the 360° photo walkthrough's table (decided by Calum, 4 Dec 2026).
-- Why: the 360° viewer was never wired into the app and its code is deleted in the same change. The table has 0 rows,
-- no other table references it, and the photos are already gone. Its four policies are dropped with it.
-- The empty `venue-hotspots` storage bucket is deleted by hand in the dashboard (Storage), since SQL can't remove buckets
-- that still list objects. Migration 093 (limits on that bucket) has nothing left to act on after this.

drop table if exists public.hotspots;
