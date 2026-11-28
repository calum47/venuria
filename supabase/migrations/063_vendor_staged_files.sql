-- 063: a vendor can read, and clean up, files it has uploaded but not yet sent.
--
-- "Read with AI" (vendor side) uploads the PDF first, reads it on the server as the signed-in vendor, and only
-- registers the document when the vendor presses Send. So the vendor must be able to:
--   * read the objects it uploaded itself (owner), in the folder of a project it is still tagged on;
--   * delete such an object while it has no document row (a cancelled or replaced file). A file that has
--     become a document can never be deleted by the vendor.
--
-- Applied live 2026-11-28.

create or replace function public.vendor_can_delete_staged_path(p_path text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.vendor_can_upload_path(p_path)
     and not exists (select 1 from public.project_documents d where d.storage_path = p_path);
$$;
revoke execute on function public.vendor_can_delete_staged_path(text) from public, anon;
grant execute on function public.vendor_can_delete_staged_path(text) to authenticated, service_role;

create policy vendor_read_own_uploaded_objects on storage.objects
  for select to authenticated
  using (bucket_id = 'project-documents' and owner_id = auth.uid()::text and public.vendor_can_upload_path(name));

create policy vendor_delete_own_staged_objects on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-documents' and owner_id = auth.uid()::text and public.vendor_can_delete_staged_path(name));
