-- Limits that make the app safe to open to strangers. Safe to run more than once.

-- 1. Request limits for link imports and AI agents. Counted per hour in a table only these functions touch.
create table if not exists usage_counts (
  subject uuid not null,
  kind text not null,
  bucket timestamptz not null,
  n int not null,
  primary key (subject, kind, bucket)
);
alter table usage_counts enable row level security;
revoke all on usage_counts from anon, authenticated;

create or replace function count_use(who uuid, what text, per_hour int, per_day int) returns boolean
language plpgsql security definer set search_path = public as $$
declare this_hour int;
begin
  if who is null then return false; end if;
  delete from usage_counts where bucket < now() - interval '2 days';
  insert into usage_counts as u values (who, what, date_trunc('hour', now()), 1)
    on conflict (subject, kind, bucket) do update set n = least(u.n + 1, per_hour + 1)
    returning n into this_hour;
  return this_hour <= per_hour and (select sum(n) from usage_counts
    where subject = who and kind = what and bucket > now() - interval '24 hours') <= per_day;
end $$;
revoke execute on function count_use(uuid, text, int, int) from public, anon, authenticated;

create or replace function take_import_quota() returns boolean
language sql security definer set search_path = public as $$ select count_use(auth.uid(), 'import', 60, 200) $$;
revoke execute on function take_import_quota() from public, anon;
grant execute on function take_import_quota() to authenticated;

create or replace function take_agent_quota() returns boolean
language sql security definer set search_path = public as $$ select count_use(token_household(), 'agent', 600, 3000) $$;
revoke execute on function take_agent_quota() from public, authenticated;
grant execute on function take_agent_quota() to anon;

-- 2. AI access tokens last 90 days. Tokens that already exist get 90 days from now.
alter table access_tokens add column if not exists expires_at timestamptz not null default now() + interval '90 days';
-- A member can make a token but cannot choose how long it lasts.
revoke insert on access_tokens from authenticated;
grant insert (token_hash, household_id, created_by) on access_tokens to authenticated;

create or replace function token_household() returns uuid
language sql stable security definer set search_path = public as $$
  select household_id from access_tokens
  where expires_at > now() and token_hash = encode(sha256(convert_to(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-household-token', 'UTF8')), 'hex')
$$;

-- Making a token clears out dead ones and keeps at most 50 per household, oldest dropped first.
create or replace function prune_tokens() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from access_tokens where household_id = new.household_id and expires_at <= now();
  delete from access_tokens where token_hash in (
    select token_hash from access_tokens where household_id = new.household_id order by created_at desc offset 49);
  return new;
end $$;
revoke execute on function prune_tokens() from public, anon, authenticated;
drop trigger if exists prune_tokens on access_tokens;
create trigger prune_tokens before insert on access_tokens for each row execute function prune_tokens();

-- 3. Row limits per household. (Recipes already stop at 10,000.)
create or replace function check_row_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare over boolean;
begin
  execute format('select exists (select 1 from %I where household_id in (select household_id from added)
    group by household_id having count(*) > %s)', tg_table_name, tg_argv[0]::int) into over;
  if over then raise exception 'Your household has reached its limit for this.'; end if;
  return null;
end $$;
revoke execute on function check_row_limit() from public, anon, authenticated;

do $$
declare t record;
begin
  for t in select * from (values ('cook_log', 20000), ('plan_weeks', 1000), ('plan_slots', 30000),
                                 ('grocery_items', 20000), ('household_invites', 20)) as v(name, max) loop
    execute format('drop trigger if exists row_limit on %I', t.name);
    execute format('create trigger row_limit after insert on %I referencing new table as added
      for each statement execute function check_row_limit(%s)', t.name, t.max);
  end loop;
end $$;

-- Size limits on the rows themselves. "not valid" leaves rows that are already there alone.
alter table cook_log drop constraint if exists cook_log_size;
alter table cook_log add constraint cook_log_size check (
  coalesce(length(notes), 0) <= 10000 and octet_length(ratings::text) <= 5000) not valid;
alter table plan_weeks drop constraint if exists plan_week_size;
alter table plan_weeks add constraint plan_week_size check (
  octet_length(overrides::text) <= 100000 and octet_length(array_to_string(guests, ',')) <= 20000) not valid;
alter table plan_slots drop constraint if exists plan_slot_size;
alter table plan_slots add constraint plan_slot_size check (
  length(recipe_id) <= 200 and coalesce(length(leftover_of), 0) <= 500) not valid;
alter table grocery_items drop constraint if exists grocery_size;
alter table grocery_items add constraint grocery_size check (
  length(name) <= 1000 and coalesce(length(quantity), 0) <= 500 and coalesce(length(aisle), 0) <= 200
  and coalesce(length(item_key), 0) <= 1000 and octet_length(array_to_string(source_recipe_ids, ',')) <= 50000) not valid;
alter table household_invites drop constraint if exists invite_size;
alter table household_invites add constraint invite_size check (length(email) <= 320 and length(person_name) <= 200) not valid;
alter table household_members drop constraint if exists member_size;
alter table household_members add constraint member_size check (length(person_name) <= 200) not valid;

-- Recipe text: 50 MB per household, about ten times a 1,600-recipe library.
create or replace function check_recipe_bytes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from recipes r where r.household_id in (select household_id from added)
             group by r.household_id
             having sum(pg_column_size(r.ingredients) + pg_column_size(r.steps) + coalesce(pg_column_size(r.notes), 0)) > 52428800)
  then raise exception 'Your recipe library is full.'; end if;
  return null;
end $$;
revoke execute on function check_recipe_bytes() from public, anon, authenticated;
drop trigger if exists recipe_bytes_added on recipes;
create trigger recipe_bytes_added after insert on recipes referencing new table as added
  for each statement execute function check_recipe_bytes();
drop trigger if exists recipe_bytes_changed on recipes;
create trigger recipe_bytes_changed after update on recipes referencing new table as added
  for each statement execute function check_recipe_bytes();

-- 4. Photo storage per household: 250 MB, or what this table says. Only the SQL editor can change it.
-- Households that exist when this first runs get 1 GB.
do $$
begin
  if to_regclass('public.household_limits') is null then
    create table household_limits (
      household_id uuid primary key references households on delete cascade,
      photo_bytes bigint not null check (photo_bytes >= 0)
    );
    insert into household_limits select id, 1073741824 from households;
  end if;
end $$;
alter table household_limits enable row level security;
revoke all on household_limits from anon, authenticated;

-- A file's size is only known after it is stored, so this checks what is already there:
-- a household can end up over by the last file (5 MB at most).
create or replace function photo_room(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(sum((metadata ->> 'size')::bigint), 0) < coalesce(
      (select photo_bytes from household_limits where household_id::text = split_part(path, '/', 1)), 262144000)
  from storage.objects where bucket_id = 'photos' and name like split_part(path, '/', 1) || '/%'
$$;
revoke execute on function photo_room(text) from public, anon;
grant execute on function photo_room(text) to authenticated;

drop policy if exists photo_quota_add on storage.objects;
create policy photo_quota_add on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'photos' or public.photo_room(name));
drop policy if exists photo_quota_replace on storage.objects;
create policy photo_quota_replace on storage.objects as restrictive for update to authenticated
  using (true) with check (bucket_id <> 'photos' or public.photo_room(name));
