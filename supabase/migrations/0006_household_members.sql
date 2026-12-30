-- Household member management. Safe to run more than once.
-- The creator is the owner: only they invite and remove people. Anyone else can leave.
-- The owner cannot be removed or leave, so a household never ends up empty.

alter table household_members add column if not exists is_owner boolean not null default false;

-- Existing households: the earliest account is the one that created it.
update household_members m set is_owner = true
where not exists (select 1 from household_members o where o.household_id = m.household_id and o.is_owner)
  and m.user_id = (
    select x.user_id from household_members x join auth.users u on u.id = x.user_id
    where x.household_id = m.household_id order by u.created_at, u.id limit 1);

create unique index if not exists household_one_owner on household_members (household_id) where is_owner;

create or replace function is_owner(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = hid and user_id = auth.uid() and is_owner)
$$;
revoke execute on function is_owner(uuid) from public, anon;
grant execute on function is_owner(uuid) to authenticated;

create or replace function create_household(household_name text, person text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into households (name) values (household_name) returning id into hid;
  insert into household_members (household_id, user_id, person_name, is_owner)
    values (hid, auth.uid(), person, true); -- fails if already in one
  return hid;
end $$;

-- Invites: members can see them, only the owner can add or cancel them.
drop policy if exists member_all on household_invites;
drop policy if exists member_read on household_invites;
drop policy if exists owner_add on household_invites;
drop policy if exists owner_cancel on household_invites;
create policy member_read on household_invites for select to authenticated using (is_member(household_id));
create policy owner_add on household_invites for insert to authenticated with check (is_owner(household_id));
create policy owner_cancel on household_invites for delete to authenticated using (is_owner(household_id));
revoke update on household_invites from authenticated;

-- Ratings are stored by person name, so two people in a household cannot share one.
create or replace function check_invite_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.person_name := btrim(new.person_name);
  if new.person_name = '' then raise exception 'Enter a name.'; end if;
  -- Already a member: nothing to invite, so setup SQL can be run again.
  if exists (select 1 from household_members m join auth.users u on u.id = m.user_id
             where m.household_id = new.household_id and lower(u.email) = new.email)
  then return null; end if;
  if exists (select 1 from household_members where household_id = new.household_id and lower(person_name) = lower(new.person_name))
     or exists (select 1 from household_invites where household_id = new.household_id and lower(person_name) = lower(new.person_name) and email <> new.email)
  then raise exception 'Someone in the household already has that name.'; end if;
  return new;
end $$;
drop trigger if exists invite_name on household_invites;
create trigger invite_name before insert on household_invites for each row execute function check_invite_name();

-- Claude connection tokens now remember who made them, so they end when that person leaves.
alter table access_tokens add column if not exists created_by uuid;
-- A token made before anyone else in the household had an account can only be the owner's.
update access_tokens t set created_by = m.user_id from household_members m
where t.created_by is null and m.household_id = t.household_id and m.is_owner
  and not exists (
    select 1 from household_members x join auth.users u on u.id = x.user_id
    where x.household_id = t.household_id and x.user_id <> m.user_id and u.created_at <= t.created_at);
alter table access_tokens alter column created_by set default auth.uid();
drop policy if exists member_all on access_tokens;
drop policy if exists member_read on access_tokens;
drop policy if exists member_add on access_tokens;
drop policy if exists member_revoke on access_tokens;
create policy member_read on access_tokens for select to authenticated using (is_member(household_id));
create policy member_add on access_tokens for insert to authenticated
  with check (is_member(household_id) and created_by = auth.uid());
create policy member_revoke on access_tokens for delete to authenticated using (is_member(household_id));
revoke update on access_tokens from authenticated;

-- Also covers rows deleted by hand in the dashboard. Tokens of unknown origin are revoked to be safe.
create or replace function after_member_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from access_tokens where household_id = old.household_id and (created_by = old.user_id or created_by is null);
  delete from household_invites where household_id = old.household_id
    and email = (select lower(email) from auth.users where id = old.user_id);
  return old;
end $$;
drop trigger if exists member_removed on household_members;
create trigger member_removed after delete on household_members for each row execute function after_member_removed();

-- The only way for the app to remove someone: the owner removes another person, or a member leaves.
create or replace function remove_member(member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare target household_members;
begin
  select * into target from household_members
    where user_id = member and household_id = (select household_id from household_members where user_id = auth.uid());
  if target.user_id is null then raise exception 'That person is not in your household.'; end if;
  if target.is_owner then raise exception 'The household owner cannot be removed.'; end if;
  if member <> auth.uid() and not is_owner(target.household_id) then
    raise exception 'Only the household owner can remove other people.';
  end if;
  delete from household_members where household_id = target.household_id and user_id = member;
end $$;
revoke execute on function remove_member(uuid) from public, anon;
grant execute on function remove_member(uuid) to authenticated;
revoke execute on function check_invite_name(), after_member_removed() from public, anon, authenticated;
