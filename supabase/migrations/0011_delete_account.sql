-- Account deletion, started by the person themselves from the web or iOS app. Safe to run more than once.
--
-- Only member: the household and everything in it is deleted. The app removes the photo files first,
-- through the storage API, because deleting their rows here would leave the files behind.
-- Others can sign in: the household stays with them (the longest-standing account becomes owner if the
-- owner left), and this person's sign-in, ratings and place at the table are removed.

-- The photo files that go with the account. Empty when someone else still shares the household.
create or replace function my_photo_paths() returns setof text
language sql stable security definer set search_path = public as $$
  select o.name from household_members me
  join storage.objects o on o.bucket_id = 'photos' and o.name like me.household_id::text || '/%'
  where me.user_id = auth.uid()
    and not exists (select 1 from household_members x where x.household_id = me.household_id and x.user_id <> me.user_id)
  limit 1000
$$;

create or replace function delete_account() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mail text; mine household_members; heir uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select lower(email) into mail from auth.users where id = me;
  select * into mine from household_members where user_id = me;
  if mine.user_id is not null then
    -- Holds off anyone joining or leaving while we decide what happens to the household.
    perform 1 from households where id = mine.household_id for update;
    select m.user_id into heir from household_members m join auth.users u on u.id = m.user_id
      where m.household_id = mine.household_id and m.user_id <> me order by u.created_at, u.id limit 1;
    if heir is null then
      if exists (select 1 from storage.objects
                 where bucket_id = 'photos' and name like mine.household_id::text || '/%')
      then raise exception 'Some photos could not be deleted yet. Try again.'; end if;
      delete from households where id = mine.household_id;
    else
      delete from household_members where household_id = mine.household_id and user_id = me;
      if mine.is_owner then
        update household_members set is_owner = true where household_id = mine.household_id and user_id = heir;
      end if;
      update cook_log set ratings = ratings - mine.person_name
        where household_id = mine.household_id and ratings ? mine.person_name;
      update households set settings = jsonb_set(settings, '{eaters}', (
          select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(settings -> 'eaters') e
          where lower(btrim(e ->> 'name')) is distinct from lower(btrim(mine.person_name))))
        where id = mine.household_id and jsonb_typeof(settings -> 'eaters') = 'array';
    end if;
  end if;
  delete from household_invites where email = mail;
  delete from oauth_codes where created_by = me;
  -- Supabase will not delete a user who still owns stored files, such as photos added to a shared library.
  update storage.objects set owner = null, owner_id = null where owner = me or owner_id = me::text;
  -- Sessions and sign-in identities go with the user.
  delete from auth.users where id = me;
end $$;

revoke execute on function my_photo_paths(), delete_account() from public, anon;
grant execute on function my_photo_paths(), delete_account() to authenticated;
