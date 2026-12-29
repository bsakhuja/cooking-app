-- Access for an AI assistant: a secret token, sent as a request header, that can read one household's
-- library and write draft weeks and cook logs. It cannot approve a week, change recipes or change settings.
-- Only a hash of the token is stored.

create table access_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  household_id uuid not null references households on delete cascade,
  created_at timestamptz not null default now()
);
alter table access_tokens enable row level security;
create policy member_all on access_tokens for all to authenticated using (is_member(household_id)) with check (is_member(household_id));
revoke all on access_tokens from anon;
grant select, insert, delete on access_tokens to authenticated;

create function token_household() returns uuid
language sql stable security definer set search_path = public as $$
  select household_id from access_tokens
  where token_hash = encode(sha256(convert_to(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-household-token', 'UTF8')), 'hex')
$$;
revoke execute on function token_household() from public;
grant execute on function token_household() to anon, authenticated;

create policy token_read on households for select to anon using (id = token_household());
create policy token_read on recipes for select to anon using (household_id = token_household());
create policy token_read on cook_log for select to anon using (household_id = token_household());
create policy token_log on cook_log for insert to anon with check (household_id = token_household());
create policy token_read on plan_slots for select to anon using (household_id = token_household());
create policy token_read on plan_weeks for select to anon using (household_id = token_household());
create policy token_draft on plan_weeks for insert to anon with check (household_id = token_household() and not approved);
create policy token_redraft on plan_weeks for update to anon
  using (household_id = token_household()) with check (household_id = token_household() and not approved);

grant select on households, recipes, cook_log, plan_slots, plan_weeks to anon;
grant insert on cook_log, plan_weeks to anon;
grant update on plan_weeks to anon;
