-- Payment "For" options, one list per user (Payments page, 2 Dec 2026).
--
--   * user_payment_labels: the choices a planner saved for the "For" field of a payment
--     (Deposit, Final payment…). The field stays free text; this list only feeds the dropdown,
--     so deleting an option never changes an existing payment.
--   * Personal on purpose: every login has its own list, not shared with the team. Starts empty.
--   * RLS: a user sees and manages only their own rows. user_id defaults to auth.uid() and the
--     policy accepts the creator directly, so insert … returning works.

create table public.user_payment_labels (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label      text not null check (char_length(btrim(label)) between 1 and 120),
  created_at timestamptz not null default now()
);
create unique index user_payment_labels_user_label_key on public.user_payment_labels (user_id, lower(btrim(label)));

alter table public.user_payment_labels enable row level security;
create policy user_manage_own_payment_labels on public.user_payment_labels
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
