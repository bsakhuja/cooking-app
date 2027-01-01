// Runs the migration against in-process Postgres with a minimal stand-in for Supabase auth.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
let db: PGlite;
let home: string;

async function as(uid: string, email: string) {
  await db.exec(`reset role; set test.uid = '${uid}'; set test.email = '${email}'; set role authenticated;`);
}
const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int n from ${table}`)).rows[0].n;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now());
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('email', current_setting('test.email', true)) $$;
    grant usage on schema auth, public to anon, authenticated;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text, metadata jsonb, owner uuid, owner_id text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema storage to authenticated;
    grant select, insert, update, delete on storage.objects to authenticated;
    insert into auth.users (id, email) values ('${A}', 'a@example.com'), ('${B}', 'b@example.com'), ('${C}', 'c@example.com');
  `);
  for (const file of ['0001_init.sql', '0002_photos.sql', '0003_claude_access.sql', '0004_claude_add_recipes.sql', '0005_grocery.sql', '0006_household_members.sql', '0007_explicit_invites_and_limits.sql', '0008_oauth.sql', '0009_favorites.sql', '0010_abuse_limits.sql', '0011_delete_account.sql'])
    await db.exec(readFileSync(new URL(`./migrations/${file}`, import.meta.url), 'utf8'));
  await as(A, 'a@example.com');
  home = (await db.query<{ id: string }>(`select create_household('Home', 'Person A') id`)).rows[0].id;
  await db.exec(`
    insert into recipes (household_id, id, title) values ('${home}', 'r1', 'Soup');
    insert into cook_log (household_id, recipe_id, date) values ('${home}', 'r1', '2026-01-01');
    insert into household_invites values ('${home}', 'b@example.com', 'Person B');
  `);
});

describe('oauth codes', () => {
  const verifier = 'v'.repeat(43);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const approve = async () => (await db.query<{ c: string }>(`select oauth_approve('app_x', 'https://a/cb', '${challenge}') c`)).rows[0].c;
  const exchange = async (code: string, hash: string, v = verifier, client = 'app_x', uri = 'https://a/cb') => {
    await db.exec(`reset role; set test.uid = ''; set role anon;`);
    return (await db.query<{ ok: boolean }>(`select oauth_exchange('${code}', '${v}', '${client}', '${uri}', '${hash.repeat(64)}') ok`)).rows[0].ok;
  };
  const owner = () => as(A, 'a@example.com');

  it('turns an approved code into a token exactly once', async () => {
    await owner();
    const code = await approve();
    expect(await exchange(code, '1')).toBe(true);
    expect(await exchange(code, '2')).toBe(false);
    await owner();
    expect((await db.query(`select created_by from access_tokens where token_hash = '${'1'.repeat(64)}'`)).rows).toEqual([{ created_by: A }]);
  });
  it('rejects a wrong secret, app or address, and an expired code', async () => {
    for (const args of [['w'.repeat(43)], [verifier, 'app_y'], [verifier, 'app_x', 'https://b/cb']] as [string, string?, string?][]) {
      await owner();
      expect(await exchange(await approve(), '3', ...args)).toBe(false);
    }
    await owner();
    const code = await approve();
    await db.exec(`reset role; update oauth_codes set expires_at = now() - interval '1 second'`);
    expect(await exchange(code, '4')).toBe(false);
  });
  it('is closed to outsiders', async () => {
    await as(C, 'c@example.com');
    await expect(approve()).rejects.toThrow(/not signed in/);
    await expect(db.query(`select * from oauth_codes`)).rejects.toThrow(/permission denied/);
    await db.exec(`reset role; set role anon;`);
    await expect(approve()).rejects.toThrow(/permission denied/);
    await db.exec(`reset role; delete from access_tokens`);
  });
});

describe('row level security', () => {
  it('hides a household from other users and blocks their writes', async () => {
    await as(C, 'c@example.com');
    expect(await count('recipes')).toBe(0);
    expect(await count('cook_log')).toBe(0);
    expect(await count('households')).toBe(0);
    await expect(db.exec(`insert into recipes (household_id, id, title) values ('${home}', 'x', 'X')`)).rejects.toThrow(/row-level security/);
    expect((await db.query<{ h: string | null }>(`select accept_invite() h`)).rows[0].h).toBeNull();
  });
  it('lets an invited email join and see the data', async () => {
    await as(B, 'B@example.com');
    await db.query(`select join_household('${home}')`);
    expect(await count('recipes')).toBe(1);
    expect(await count('household_members')).toBe(2);
  });
  it('keeps photos inside the household', async () => {
    const insert = `insert into storage.objects values ('photos', '${home}/r1/0.jpg')`;
    await as(C, 'c@example.com');
    await expect(db.exec(insert)).rejects.toThrow(/row-level security/);
    await as(A, 'a@example.com');
    await db.exec(insert);
    await as(C, 'c@example.com');
    expect(await count('storage.objects')).toBe(0);
  });
  it('lets an access token read and draft, but not approve or edit', async () => {
    const token = 'cook_' + 'f'.repeat(64);
    await as(A, 'a@example.com');
    await db.exec(`insert into access_tokens (token_hash, household_id) values (encode(sha256(convert_to('${token}','UTF8')),'hex'), '${home}')`);
    const anon = (t: string) => db.exec(`reset role; set test.uid = ''; set request.headers = '{"x-household-token":"${t}"}'; set role anon;`);
    await anon('wrong');
    expect(await count('recipes')).toBe(0);
    await expect(db.exec(`insert into plan_weeks (household_id, start_date) values ('${home}', '2027-01-04')`)).rejects.toThrow(/row-level security/);
    await anon(token);
    expect([await count('recipes'), await count('households')]).toEqual([1, 1]);
    await db.exec(`insert into plan_weeks (household_id, start_date, approved) values ('${home}', '2027-01-04', false)`);
    await expect(db.exec(`update plan_weeks set approved = true`)).rejects.toThrow(/row-level security/);
    await expect(db.exec(`update recipes set title = 'x'`)).rejects.toThrow(/permission denied/);
    await db.exec(`insert into recipes (household_id, id, title) values ('${home}', 'r2', 'Stew')`);
    await expect(db.exec(`insert into recipes (household_id, id, title) values ('00000000-0000-0000-0000-0000000000ff', 'r3', 'X')`)).rejects.toThrow(/row-level security/);
    await expect(db.exec(`insert into recipes (household_id, id, title, rating) values ('${home}', 'r3', 'X', 5)`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`delete from recipes`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`insert into plan_slots values ('${home}', '2027-01-04', 'dinner', 'r1')`)).rejects.toThrow(/permission denied/);
    await expect(db.query('select * from access_tokens')).rejects.toThrow(/permission denied/);
    await db.exec(`reset request.headers`);
  });
  it('gives signed-out users nothing', async () => {
    await db.exec(`reset role; set role anon;`);
    expect(await count('recipes')).toBe(0);
    await expect(db.query('select * from grocery_items')).rejects.toThrow(/permission denied/);
    await expect(db.query(`select create_household('x','y')`)).rejects.toThrow(/permission denied/);
  });
});

describe('other households', () => {
  it('cannot read or change another household, table by table', async () => {
    await as(C, 'c@example.com');
    await db.query(`select create_household('Other', 'Person C')`);
    for (const table of ['recipes', 'cook_log', 'plan_weeks', 'plan_slots', 'grocery_items', 'household_members', 'household_invites', 'access_tokens', 'households']) {
      const where = table === 'households' ? `id = '${home}'` : `household_id = '${home}'`;
      expect((await db.query(`select * from ${table} where ${where}`)).rows).toEqual([]);
      const deleted = await db.query(`delete from ${table} where ${where}`).catch(() => ({ affectedRows: 0 }));
      expect(deleted.affectedRows ?? 0).toBe(0);
    }
    await db.exec(`reset role; delete from household_members where user_id = '${C}'`);
  });

  it('cannot pull someone in by inviting their address', async () => {
    await as(C, 'c@example.com');
    const other = (await db.query<{ id: string }>(`select create_household('Trap', 'Person C') id`)).rows[0].id;
    await db.exec(`insert into household_invites values ('${other}', 'd@example.com', 'Person D')`);
    await as('00000000-0000-0000-0000-00000000000d', 'd@example.com');
    expect((await db.query<{ id: string | null }>(`select accept_invite() id`)).rows[0].id).toBeNull();
    expect(await count('household_members')).toBe(0);
    expect((await db.query(`select * from my_invites()`)).rows).toEqual([{ household_id: other, household_name: 'Trap', invited_by: 'c@example.com' }]);
    await db.exec(`reset role; delete from households where id = '${other}'`);
  });

  it('limits the size of what an account can store', async () => {
    await as(A, 'a@example.com');
    await expect(db.exec(`insert into recipes (household_id, id, title) values ('${home}', 'big', repeat('x', 1001))`)).rejects.toThrow(/recipe_size/);
    await expect(db.exec(`insert into recipes (household_id, id, title) select '${home}', 'n' || n, 'X' from generate_series(1, 10001) n`)).rejects.toThrow(/10,000/);
    await db.exec(`reset role`);
    expect((await db.query(`select file_size_limit::int size, allowed_mime_types types from storage.buckets`)).rows).toEqual([{ size: 5242880, types: ['image/jpeg'] }]);
  });
});

describe('grocery check-offs', () => {
  it('are one row per item and week, private to the household', async () => {
    const tick = `insert into grocery_items (household_id, week_start, item_key, name, checked) values ('${home}', '2027-01-04', 'egg', 'eggs', true)
      on conflict (household_id, week_start, item_key) do update set checked = excluded.checked`;
    await as(A, 'a@example.com');
    await db.exec(tick);
    await db.exec(tick);
    expect(await count('grocery_items')).toBe(1);
    await as(C, 'c@example.com');
    expect(await count('grocery_items')).toBe(0);
    await expect(db.exec(tick)).rejects.toThrow(/row-level security/);
  });
});

describe('household members', () => {
  const sql = readFileSync(new URL('./migrations/0006_household_members.sql', import.meta.url), 'utf8');
  const token = 'cook_' + 'e'.repeat(64);
  const hash = `encode(sha256(convert_to('${token}','UTF8')),'hex')`;
  const withToken = () => db.exec(`reset role; set test.uid = ''; set request.headers = '{"x-household-token":"${token}"}'; set role anon;`);
  const invite = (email: string, name: string) =>
    db.exec(`insert into household_invites values ('${home}', '${email}', '${name}')`);

  it('lets only the owner invite, with a name nobody else has', async () => {
    await as(B, 'b@example.com');
    await expect(invite('c@example.com', 'Person C')).rejects.toThrow(/row-level security/);
    await expect(db.exec(`insert into household_members values ('${home}', '${C}', 'Me')`)).rejects.toThrow(/permission denied|row-level security/);
    await as(C, 'c@example.com');
    await expect(invite('c@example.com', 'Person C')).rejects.toThrow(/row-level security/);
    await as(A, 'a@example.com');
    await expect(invite('c@example.com', ' person a ')).rejects.toThrow(/already has that name/);
  });

  it('stops members removing others, and keeps the owner', async () => {
    await as(B, 'b@example.com');
    await expect(db.query(`select remove_member('${A}')`)).rejects.toThrow(/owner cannot be removed/);
    await as(C, 'c@example.com');
    await expect(db.query(`select remove_member('${B}')`)).rejects.toThrow(/not in your household/);
    await as(A, 'a@example.com');
    await expect(db.query(`select remove_member('${A}')`)).rejects.toThrow(/owner cannot be removed/);
  });

  it('cannot be used to plant a token in someone else\'s name', async () => {
    await as(B, 'b@example.com');
    await expect(db.exec(`insert into access_tokens (token_hash, household_id, created_by) values (${hash}, '${home}', '${A}')`)).rejects.toThrow(/row-level security/);
  });

  it('cuts off a removed member and their token at once, keeping history', async () => {
    await as(B, 'b@example.com');
    await db.exec(`insert into access_tokens (token_hash, household_id) values (${hash}, '${home}')`);
    await db.exec(`insert into cook_log (household_id, recipe_id, date, ratings) values ('${home}', 'r1', '2027-01-01', '{"Person B":5}')`);
    await withToken();
    expect(await count('households')).toBe(1);
    await as(A, 'a@example.com');
    const before = await count('cook_log');
    await db.query(`select remove_member('${B}')`);
    expect(await count('cook_log')).toBe(before);
    await withToken();
    expect(await count('households')).toBe(0);
    await as(B, 'b@example.com');
    for (const t of ['households', 'recipes', 'cook_log', 'household_members', 'storage.objects']) expect(await count(t)).toBe(0);
    expect((await db.query(`select * from my_invites()`)).rows).toEqual([]);
    await expect(db.query(`select join_household('${home}')`)).rejects.toThrow(/no longer there/);
  });

  it('lets a re-invited person join and then leave', async () => {
    await as(A, 'a@example.com');
    await invite('b@example.com', 'Person B');
    await as(B, 'b@example.com');
    await db.query(`select join_household('${home}')`);
    expect(await count('household_members')).toBe(2);
    await db.query(`select remove_member('${B}')`);
    expect(await count('recipes')).toBe(0);
  });

  it('can be run again, and gives an older household its first account as owner', async () => {
    await db.exec(`reset role; update household_members set is_owner = false;`);
    await db.exec(sql);
    await db.exec(sql);
    await as(A, 'a@example.com');
    expect((await db.query(`select user_id from household_members where is_owner`)).rows).toEqual([{ user_id: A }]);
  });
});

describe('household migration with someone added by hand', () => {
  const file = (name: string) => readFileSync(new URL(`./migrations/${name}`, import.meta.url), 'utf8');
  const sql = file('0006_household_members.sql');
  // The setup statement given to add a second person from the SQL editor.
  const byHand = `insert into household_invites
    select household_id, 'b@example.com', 'Person B' from household_members
    where user_id = (select id from auth.users where email = 'a@example.com')
    on conflict do nothing`;

  async function older() {
    const old = new PGlite();
    await old.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key, email text, created_at timestamptz not null);
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
      create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('email', current_setting('test.email', true)) $$;
      grant usage on schema auth, public to anon, authenticated;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (bucket_id text, name text, metadata jsonb, owner uuid, owner_id text);
      create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
      insert into auth.users values ('${A}', 'a@example.com', '2026-01-01'), ('${B}', 'b@example.com', '2026-03-01');
    `);
    for (const name of ['0001_init.sql', '0002_photos.sql', '0003_claude_access.sql', '0004_claude_add_recipes.sql', '0005_grocery.sql'])
      await old.exec(file(name));
    await old.exec(`set test.uid = '${A}'; select create_household('Home', 'Person A');
      insert into access_tokens (token_hash, household_id, created_at) select repeat('a', 64), id, '2026-02-01' from households;`);
    return old;
  }
  const join = (old: PGlite) => old.exec(`set test.uid = '${B}'; set test.email = 'b@example.com'; select accept_invite();`);
  const state = async (old: PGlite) => ({
    members: (await old.query(`select person_name, is_owner from household_members order by person_name`)).rows,
    invites: (await old.query(`select email from household_invites`)).rows,
    tokens: (await old.query(`select created_by from access_tokens`)).rows,
  });
  const done = {
    members: [{ person_name: 'Person A', is_owner: true }, { person_name: 'Person B', is_owner: false }],
    invites: [],
    tokens: [{ created_by: A }],
  };

  it.each([
    ['added and joined before the migration', [byHand, 'join', sql, byHand, sql]],
    ['invited before the migration, joins after', [byHand, sql, byHand, 'join', byHand]],
    ['added after the migration', [sql, byHand, byHand, 'join', sql, byHand]],
  ])('works when %s', async (_name, steps) => {
    const old = await older();
    for (const step of steps) await (step === 'join' ? join(old) : old.exec(step));
    expect(await state(old)).toEqual(done);
  });
});

describe('abuse limits', () => {
  const admin = (sql: string) => db.exec(`reset role; ${sql}`);
  const anon = (t: string) => db.exec(`reset role; set test.uid = ''; set request.headers = '{"x-household-token":"${t}"}'; set role anon;`);
  const ask = async (fn: string) => (await db.query<{ ok: boolean }>(`select ${fn}() ok`)).rows[0].ok;
  const token = 'cook_' + 'e'.repeat(64);
  const add = () => db.exec(`insert into access_tokens (token_hash, household_id) values (encode(sha256(convert_to('${token}','UTF8')),'hex'), '${home}')`);
  beforeAll(() => admin(`delete from access_tokens`));

  it('counts imports per person and agent requests per household', async () => {
    await as(A, 'a@example.com');
    expect(await ask('take_import_quota')).toBe(true);
    await admin(`update usage_counts set n = 60`);
    await as(A, 'a@example.com');
    expect(await ask('take_import_quota')).toBe(false);
    await admin(`update usage_counts set n = 200, bucket = bucket - interval '2 hours'`);
    await as(A, 'a@example.com');
    expect(await ask('take_import_quota')).toBe(false); // daily limit
    await expect(db.query(`select * from usage_counts`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`select count_use('${A}', 'import', 9999, 9999)`)).rejects.toThrow(/permission denied/);
    await expect(ask('take_agent_quota')).rejects.toThrow(/permission denied/);
    await anon('unknown');
    expect(await ask('take_agent_quota')).toBe(false);
  });
  it('expires tokens after 90 days, and members cannot extend that', async () => {
    await as(A, 'a@example.com');
    await add();
    await expect(db.exec(`insert into access_tokens (token_hash, household_id, expires_at) values ('${'a'.repeat(64)}', '${home}', '2999-01-01')`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`update access_tokens set expires_at = '2999-01-01'`)).rejects.toThrow(/permission denied/);
    await anon(token);
    expect(await ask('take_agent_quota')).toBe(true);
    expect(await count('recipes')).toBeGreaterThan(0);
    await admin('');
    const days = (await db.query<{ d: number }>(`select round(extract(epoch from expires_at - now()) / 86400)::int d from access_tokens`)).rows[0].d;
    expect(days).toBe(90);
    await admin(`update access_tokens set expires_at = now() - interval '1 second'`);
    await anon(token);
    expect(await count('recipes')).toBe(0);
    await db.exec(`reset request.headers`);
  });
  it('stops a household filling tables', async () => {
    await as(A, 'a@example.com');
    const invites = (n: number) => db.exec(`insert into household_invites (household_id, email, person_name)
      select '${home}', 'x' || i || '@example.com', 'Guest ' || i from generate_series(1, ${n}) i`);
    await expect(invites(21)).rejects.toThrow(/reached its limit/);
    await invites(5);
    await expect(db.exec(`insert into cook_log (household_id, recipe_id, date, notes) values ('${home}', 'r1', '2026-01-02', repeat('x', 10001))`)).rejects.toThrow(/cook_log_size/);
  });
  it('stops photo uploads once the household is full', async () => {
    const put = (name: string, size: number) => db.exec(`insert into storage.objects values ('photos', '${home}/r1/${name}.jpg', '{"size": ${size}}')`);
    await as(A, 'a@example.com');
    await put('1', 262144000);
    await expect(put('2', 1)).rejects.toThrow(/row-level security/);
    await expect(db.exec(`update storage.objects set metadata = '{"size": 5}'`)).rejects.toThrow(/row-level security/);
    await expect(db.exec(`insert into household_limits values ('${home}', 999999999999)`)).rejects.toThrow(/permission denied/);
    await admin(`insert into household_limits values ('${home}', 1073741824)`);
    await as(A, 'a@example.com');
    await put('2', 1);
  });
  it('can be run again', async () => {
    await admin('');
    await db.exec(readFileSync(new URL('./migrations/0010_abuse_limits.sql', import.meta.url), 'utf8'));
  });
});

describe('account deletion', () => {
  const D = '00000000-0000-0000-0000-00000000000d';
  const E = '00000000-0000-0000-0000-00000000000e';
  let house: string;
  const admin = () => db.exec(`reset role; set test.uid = '';`);
  const total = async (sql: string) => (await db.query<{ n: number }>(`select count(*)::int n from ${sql}`)).rows[0].n;

  beforeAll(async () => {
    await admin();
    await db.exec(`insert into auth.users (id, email, created_at) values ('${D}', 'd@example.com', '2026-01-01'), ('${E}', 'e@example.com', '2026-02-01')`);
    await as(D, 'd@example.com');
    house = (await db.query<{ id: string }>(`select create_household('Two', 'Dee') id`)).rows[0].id;
    await db.exec(`
      insert into recipes (household_id, id, title) values ('${house}', 'x', 'Stew');
      insert into cook_log (household_id, recipe_id, date, ratings) values ('${house}', 'x', '2026-03-01', '{"Dee": 5, "Eve": 3}');
      update households set settings = '{"eaters": [{"name": "dee"}, {"name": "Eve"}]}' where id = '${house}';
      insert into household_invites values ('${house}', 'e@example.com', 'Eve');
    `);
    await as(E, 'e@example.com');
    await db.query(`select join_household('${house}')`);
    await admin();
    await db.exec(`insert into storage.objects (bucket_id, name, owner, owner_id) values ('photos', '${house}/x/0.jpg', '${D}', '${D}')`);
  });

  it('is closed to signed-out callers', async () => {
    await db.exec(`reset role; set test.uid = ''; set role anon;`);
    await expect(db.query(`select delete_account()`)).rejects.toThrow(/permission denied/);
  });

  it('keeps a shared household, hands on ownership and removes only that person', async () => {
    await as(D, 'd@example.com');
    expect((await db.query(`select my_photo_paths()`)).rows).toEqual([]);
    await db.query(`select delete_account()`);
    await admin();
    expect(await total(`auth.users where id = '${D}'`)).toBe(0);
    expect((await db.query(`select user_id, is_owner from household_members where household_id = '${house}'`)).rows).toEqual([{ user_id: E, is_owner: true }]);
    expect((await db.query(`select ratings from cook_log where household_id = '${house}'`)).rows).toEqual([{ ratings: { Eve: 3 } }]);
    expect((await db.query(`select settings -> 'eaters' e from households where id = '${house}'`)).rows).toEqual([{ e: [{ name: 'Eve' }] }]);
    expect(await total(`recipes where household_id = '${house}'`)).toBe(1);
    expect(await total(`storage.objects where owner is null and owner_id is null and name like '${house}/%'`)).toBe(1);
  });

  it('deletes everything for the only member, once the photos are gone', async () => {
    await as(E, 'e@example.com');
    expect((await db.query(`select my_photo_paths() p`)).rows).toEqual([{ p: `${house}/x/0.jpg` }]);
    await expect(db.query(`select delete_account()`)).rejects.toThrow(/photos/);
    await admin();
    await db.exec(`delete from storage.objects where name like '${house}/%'`);
    await as(E, 'e@example.com');
    await db.query(`select delete_account()`);
    await admin();
    for (const table of ['households where id', 'recipes where household_id', 'cook_log where household_id', 'household_members where household_id'])
      expect(await total(`${table} = '${house}'`)).toBe(0);
    expect(await total(`auth.users where id = '${E}'`)).toBe(0);
    // The household from the other tests is untouched.
    expect(await total(`households where id = '${home}'`)).toBe(1);
  });
});
