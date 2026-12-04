-- 098: a website for every vendor.
--   rental_companies.website  the vendor account sets it in its own Settings (update_my_vendor_profile).
--   team_vendors.website      the planner's vendor library card; for a vendor that has a Venuria account it is copied
--                             from the account, like the other contact fields (team_vendors_pull_company), and locked.
-- Stored with a scheme: a bare "flors.com" becomes "https://flors.com". Only http(s) links are accepted, so the
-- value is always safe to use as a link.

alter table public.rental_companies
  add column if not exists website text
    check (website is null or (char_length(website) <= 300 and website ~* '^https?://[^\s]+$'));

alter table public.team_vendors
  add column if not exists website text
    check (website is null or (char_length(website) <= 300 and website ~* '^https?://[^\s]+$'));

-- Shared clean-up: trim, empty = null, add https:// when no scheme was typed.
create or replace function public.vendor_normalize_website(p text)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select case
    when nullif(btrim(coalesce(p, '')), '') is null then null
    when btrim(p) ~* '^https?://' then left(btrim(p), 300)
    else left('https://' || btrim(p), 300)
  end;
$function$;

-- The vendor's own details, now with the website. Same rules as 050 otherwise.
drop function if exists public.update_my_vendor_profile(text, text, text, jsonb);
create or replace function public.update_my_vendor_profile(p_contact_name text, p_phone text, p_email text, p_instagrams jsonb, p_website text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  cleaned jsonb := '[]'::jsonb;
  item jsonb;
  h text;
  seen text[] := '{}';
  main_handle text := null;
begin
  if p_instagrams is not null and jsonb_typeof(p_instagrams) = 'array' then
    for item in select * from jsonb_array_elements(p_instagrams) loop
      h := left(regexp_replace(btrim(coalesce(item->>'handle', '')), '^@+', ''), 60);
      continue when h = '' or lower(h) = any(seen);
      exit when array_length(seen, 1) >= 10;
      seen := seen || lower(h);
      if main_handle is null and coalesce((item->>'main')::boolean, false) then main_handle := h; end if;
      cleaned := cleaned || jsonb_build_array(jsonb_build_object('handle', h, 'main', false));
    end loop;
    if main_handle is null and jsonb_array_length(cleaned) > 0 then main_handle := cleaned->0->>'handle'; end if;
    cleaned := coalesce((
      select jsonb_agg(jsonb_build_object('handle', e->>'handle', 'main', (e->>'handle') = main_handle))
        from jsonb_array_elements(cleaned) e), '[]'::jsonb);
  end if;

  update public.rental_companies rc
     set contact_name      = nullif(left(btrim(coalesce(p_contact_name, '')), 120), ''),
         phone             = nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
         contact_email     = nullif(left(btrim(coalesce(p_email, '')), 120), ''),
         instagram_handles = cleaned,
         instagram         = main_handle,
         website           = public.vendor_normalize_website(p_website)
   where rc.id in (select rm.rental_company_id from public.rental_managers rm where rm.user_id = auth.uid());
  if not found then
    raise exception 'No vendor account is linked to this login' using errcode = '42501';
  end if;
end;
$function$;
revoke execute on function public.update_my_vendor_profile(text, text, text, jsonb, text) from public, anon;
grant execute on function public.update_my_vendor_profile(text, text, text, jsonb, text) to authenticated;

-- Planner-typed websites are cleaned the same way.
create or replace function public.team_vendors_normalize_website()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  new.website := public.vendor_normalize_website(new.website);
  return new;
end;
$function$;
drop trigger if exists team_vendors_normalize_website on public.team_vendors;
-- Named to sort before team_vendors_pull_company, so an account's website (already clean) wins.
create trigger team_vendors_normalize_website
  before insert or update on public.team_vendors
  for each row execute function public.team_vendors_normalize_website();

-- Copy the website from the vendor account along with the other contact fields.
create or replace function public.team_vendors_pull_company()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare c record;
begin
  if new.rental_company_id is not null then
    select name, contact_name, phone, contact_email, instagram, website into c
      from public.rental_companies where id = new.rental_company_id;
    if found then
      if tg_op = 'INSERT' or old.rental_company_id is distinct from new.rental_company_id then
        new.name := left(c.name, 80);
      end if;
      new.contact_name := c.contact_name;
      new.phone        := c.phone;
      new.email        := c.contact_email;
      new.instagram    := c.instagram;
      new.website      := c.website;
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.rental_company_push_contacts()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.contact_name is distinct from old.contact_name
     or new.phone is distinct from old.phone
     or new.contact_email is distinct from old.contact_email
     or new.instagram is distinct from old.instagram
     or new.website is distinct from old.website then
    update public.team_vendors set rental_company_id = rental_company_id where rental_company_id = new.id;
  end if;
  return new;
end;
$function$;
