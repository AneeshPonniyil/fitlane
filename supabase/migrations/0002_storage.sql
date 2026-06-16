-- ============================================================================
-- Progress-photo storage (SPEC §4: photos in a private bucket; signed URLs only;
-- each file's path ties to the owning trainer).
-- File path convention enforced by the app:  {trainer_id}/{client_id}/{filename}
-- The first path segment is the trainer id, so the policy below checks it.
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false)
on conflict (id) do nothing;

-- A trainer may read/write only files whose first path segment is their own uid.
create policy "trainer reads own photos"
  on storage.objects for select
  using (bucket_id = 'progress-photos'
         and (storage.foldername(name))[1] = auth.uid()::text);

create policy "trainer writes own photos"
  on storage.objects for insert
  with check (bucket_id = 'progress-photos'
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "trainer updates own photos"
  on storage.objects for update
  using (bucket_id = 'progress-photos'
         and (storage.foldername(name))[1] = auth.uid()::text);

create policy "trainer deletes own photos"
  on storage.objects for delete
  using (bucket_id = 'progress-photos'
         and (storage.foldername(name))[1] = auth.uid()::text);
