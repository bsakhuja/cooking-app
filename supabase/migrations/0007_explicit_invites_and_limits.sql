-- Safe to run more than once.

-- 1. An invite needs a yes. Before this, signing in joined whoever had invited that address, so a stranger
-- could invite someone who had not signed up yet and receive everything they then added.
-- accept_invite() stays so that older copies of the apps do not error, but it no longer joins anything.
create or replace function accept_invite() returns uuid
language sql security definer set search_path = public as $$ select null::uuid $$;

create or replace function my_invites() returns table (household_id uuid, household_name text, invited_by text)
language sql stable security definer set search_path = public as $$
  select h.id, h.name, u.email::text
  from household_invites i
  join households h on h.id = i.household_id
  join household_members m on m.household_id = i.household_id and m.is_owner
  join auth.users u on u.id = m.user_id
  where i.email = lower(auth.jwt() ->> 'email')
  order by h.name, h.id
$$;

create or replace function join_household(household uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv household_invites;
begin
  select * into inv from household_invites i
    where i.household_id = household and i.email = lower(auth.jwt() ->> 'email');
  if inv.household_id is null then raise exception 'That invite is no longer there.'; end if;
  insert into household_members (household_id, user_id, person_name)
    values (inv.household_id, auth.uid(), inv.person_name); -- fails if already in one
  delete from household_invites i where i.household_id = inv.household_id and i.email = inv.email;
  return inv.household_id;
end $$;
revoke execute on function my_invites(), join_household(uuid) from public, anon;
grant execute on function my_invites(), join_household(uuid) to authenticated;

-- 2. Photos: JPEG only, 5 MB each. The app shrinks photos well below this before uploading.
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'] where id = 'photos';

-- 3. Generous size limits, so one account cannot fill the database with a few huge rows or endless recipes.
-- "not valid" leaves rows that are already there alone.
alter table recipes drop constraint if exists recipe_size;
alter table recipes add constraint recipe_size check (
  length(id) <= 200 and length(title) <= 1000 and coalesce(length(notes), 0) <= 50000
  and coalesce(length(source_url), 0) <= 4000 and coalesce(length(source_name), 0) <= 500
  and octet_length(ingredients::text) <= 200000 and octet_length(steps::text) <= 500000
  and octet_length(array_to_string(tags, ',')) <= 10000) not valid;
alter table households drop constraint if exists household_size;
alter table households add constraint household_size check (
  length(name) <= 200 and octet_length(settings::text) <= 200000) not valid;

create or replace function check_recipe_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from recipes where household_id in (select household_id from added)
             group by household_id having count(*) > 10000)
  then raise exception 'A household can hold up to 10,000 recipes.'; end if;
  return null;
end $$;
revoke execute on function check_recipe_count() from public, anon, authenticated;
drop trigger if exists recipe_count on recipes;
create trigger recipe_count after insert on recipes referencing new table as added
  for each statement execute function check_recipe_count();
