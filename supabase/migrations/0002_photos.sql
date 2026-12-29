-- Recipe photos live in a private storage bucket at <household id>/<recipe id>/<n>.jpg.
alter table recipes add column photo_count smallint not null default 0;

insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;

create policy household_photos on storage.objects for all to authenticated
  using (bucket_id = 'photos' and public.is_member(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'photos' and public.is_member(((storage.foldername(name))[1])::uuid));
