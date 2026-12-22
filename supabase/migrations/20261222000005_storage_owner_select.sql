-- Storage deletes need SELECT as well as DELETE on storage.objects: without a select policy,
-- remove() silently matches zero rows, so photos replaced in the edit page were never deleted.
-- Owners may see objects in their own folder only. Public photo URLs don't use this
-- (the bucket is public), so this exposes nothing new.
create policy "Users see own listing photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
