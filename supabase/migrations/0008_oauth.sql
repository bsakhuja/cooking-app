-- OAuth sign-in for AI agents. Safe to run more than once.
-- A signed-in member approves an app, which gets a one-time code. The app swaps the code (plus its PKCE
-- secret) for an ordinary access token, so it has exactly the same limits as a token pasted by hand.

create table if not exists oauth_codes (
  code_hash text primary key,
  household_id uuid not null references households on delete cascade,
  created_by uuid not null,
  client_id text not null check (length(client_id) <= 8000),
  redirect_uri text not null check (length(redirect_uri) <= 500),
  code_challenge text not null check (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  expires_at timestamptz not null
);
-- Only the two functions below touch this table.
alter table oauth_codes enable row level security;
revoke all on oauth_codes from anon, authenticated;

create or replace function oauth_approve(client text, redirect text, challenge text) returns text
language plpgsql security definer set search_path = public as $$
declare hid uuid; code text;
begin
  select household_id into hid from household_members where user_id = auth.uid();
  if hid is null then raise exception 'not signed in'; end if;
  code := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  delete from oauth_codes where expires_at < now() or created_by = auth.uid();
  insert into oauth_codes values (encode(sha256(convert_to(code, 'UTF8')), 'hex'), hid, auth.uid(),
    client, redirect, challenge, now() + interval '5 minutes');
  return code;
end $$;

create or replace function oauth_exchange(code text, verifier text, client text, redirect text, new_token_hash text)
returns boolean language plpgsql security definer set search_path = public as $$
declare c oauth_codes;
begin
  -- A code is used up by the first attempt, right or wrong.
  delete from oauth_codes where code_hash = encode(sha256(convert_to(code, 'UTF8')), 'hex') returning * into c;
  if c.code_hash is null or c.expires_at < now() or c.client_id <> client or c.redirect_uri <> redirect
     or c.code_challenge <> rtrim(translate(encode(sha256(convert_to(verifier, 'UTF8')), 'base64'), '+/', '-_'), '=')
     or not exists (select 1 from household_members m where m.household_id = c.household_id and m.user_id = c.created_by)
  then return false; end if;
  insert into access_tokens (token_hash, household_id, created_by) values (new_token_hash, c.household_id, c.created_by);
  return true;
end $$;

revoke execute on function oauth_approve(text, text, text) from public, anon;
grant execute on function oauth_approve(text, text, text) to authenticated;
revoke execute on function oauth_exchange(text, text, text, text, text) from public;
grant execute on function oauth_exchange(text, text, text, text, text) to anon;
