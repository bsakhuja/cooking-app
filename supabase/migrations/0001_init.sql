-- Cooking app schema. One household owns all data; members see only their household.
-- Shared by the web app now and the native iOS app later.

create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  settings jsonb not null default '{}'::jsonb, -- diet rules, proteins, location, servings
  created_at timestamptz not null default now()
);

create table household_members (
  household_id uuid not null references households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  person_name text not null,
  primary key (household_id, user_id),
  unique (user_id) -- one household per user for now
);

create table household_invites (
  household_id uuid not null references households on delete cascade,
  email text not null check (email = lower(email)),
  person_name text not null,
  primary key (household_id, email)
);

create table recipes (
  household_id uuid not null references households on delete cascade,
  id text not null,
  title text not null,
  source_url text,
  source_name text,
  source_type text not null default 'other' check (source_type in ('nyt','saved','new','other')),
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  tags text[] not null default '{}',
  servings numeric,
  total_minutes numeric,
  notes text,
  rating smallint check (rating between 1 and 5),
  marked_cooked boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (household_id, id)
);

create table cook_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  recipe_id text not null,
  date date not null,
  ratings jsonb not null default '{}'::jsonb,
  notes text,
  would_repeat boolean,
  foreign key (household_id, recipe_id) references recipes (household_id, id) on delete cascade
);

create table plan_weeks (
  household_id uuid not null references households on delete cascade,
  start_date date not null,
  guests text[] not null default '{}',
  overrides jsonb not null default '{}'::jsonb,
  approved boolean not null default false,
  primary key (household_id, start_date)
);

create table plan_slots (
  household_id uuid not null,
  date date not null,
  meal text not null check (meal in ('dinner','lunch')),
  recipe_id text not null,
  leftover_of text,
  primary key (household_id, date, meal, recipe_id),
  foreign key (household_id, recipe_id) references recipes (household_id, id) on delete cascade
);

create table grocery_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  quantity text,
  aisle text,
  checked boolean not null default false,
  source_recipe_ids text[] not null default '{}'
);

create index on cook_log (household_id, recipe_id);
create index on grocery_items (household_id);

-- security definer so policies on household_members do not recurse into themselves
create function is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = hid and user_id = auth.uid())
$$;

create function create_household(household_name text, person text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into households (name) values (household_name) returning id into hid;
  insert into household_members values (hid, auth.uid(), person); -- fails if already in one
  return hid;
end $$;

-- Joins the signed-in user to the household that invited their email address.
create function accept_invite() returns uuid
language plpgsql security definer set search_path = public as $$
declare inv household_invites;
begin
  select * into inv from household_invites where email = lower(auth.jwt() ->> 'email') limit 1;
  if inv is null then return null; end if;
  insert into household_members values (inv.household_id, auth.uid(), inv.person_name);
  delete from household_invites where household_id = inv.household_id and email = inv.email;
  return inv.household_id;
end $$;

alter table households enable row level security;
alter table household_members enable row level security;
alter table household_invites enable row level security;
alter table recipes enable row level security;
alter table cook_log enable row level security;
alter table plan_weeks enable row level security;
alter table plan_slots enable row level security;
alter table grocery_items enable row level security;

create policy member_read on households for select to authenticated using (is_member(id));
create policy member_update on households for update to authenticated using (is_member(id)) with check (is_member(id));
create policy member_read on household_members for select to authenticated using (is_member(household_id));
create policy member_all on household_invites for all to authenticated using (is_member(household_id)) with check (is_member(household_id));
create policy member_all on recipes for all to authenticated using (is_member(household_id)) with check (is_member(household_id));
create policy member_all on cook_log for all to authenticated using (is_member(household_id)) with check (is_member(household_id));
create policy member_all on plan_weeks for all to authenticated using (is_member(household_id)) with check (is_member(household_id));
create policy member_all on plan_slots for all to authenticated using (is_member(household_id)) with check (is_member(household_id));
create policy member_all on grocery_items for all to authenticated using (is_member(household_id)) with check (is_member(household_id));

-- Explicit grants; signed-out (anon) users get nothing.
revoke all on all tables in schema public from anon;
grant select, update on households to authenticated;
grant select on household_members to authenticated;
grant select, insert, update, delete on household_invites, recipes, cook_log, plan_weeks, plan_slots, grocery_items to authenticated;
revoke execute on function create_household(text, text), accept_invite() from public, anon;
grant execute on function create_household(text, text), accept_invite(), is_member(uuid) to authenticated;
