-- 093: size and type limits on the venue-hotspots bucket (audit, 2 Dec 2026).
-- Why: the bucket is public and had no limits; it holds the 360° photos (843 MB, JPEGs up to 17 MB) and is most
-- of the project's storage. Limits apply to new uploads only; existing files are untouched.

update storage.buckets
   set file_size_limit = 26214400,  -- 25 MB
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'venue-hotspots';
