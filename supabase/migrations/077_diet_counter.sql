-- Diet counter (decisions set 1 Dec 2026, To Do Phase 37). Applied to live Supabase on 1 Dec 2026.
--
-- The planner clicks "Count diets"; Claude reads each guest's free-text dietary answer into short
-- labels (diet_ai), remembering the exact text it read (diet_ai_source) so only new or changed
-- answers are read next time. The planner may correct the reading (diet_planner); the text it was
-- corrected against is kept (diet_planner_source) so a later change by the guest flags the row
-- again. Counts use the planner's correction when there is one. Nothing is read automatically.
-- No new policies: the existing guests policies cover these columns.

alter table public.guests
  add column diet_ai text check (char_length(diet_ai) <= 300),
  add column diet_ai_source text,
  add column diet_planner text check (char_length(diet_planner) <= 300),
  add column diet_planner_source text;
alter table public.projects add column diet_counted_at timestamptz;
