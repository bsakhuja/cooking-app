# Simmer & Fig

Recipe library grouped Cooked / Planned / Not cooked, cook log with per-person ratings, cook mode
(steps, timers, scaling, screen stays on), a rule-based weekly planner (draft, approve, carry-over; pick, change, add or remove dinners on any day; set leftovers nights and what they are from), file import from the Add recipe window (Crouton `.crumb`, Paprika, Mela or schema.org recipe JSON; photos are shrunk to 1200px; re-running an import only fills gaps).

    npm install && npm run dev     # run locally on sample data (localStorage)
    npm test                       # tests, including database access rules

## Favorites
Tap the heart on a recipe. Favorites are shared by the household, have their own filter and search word, and are
slightly preferred by the weekly draft. Needs `supabase/migrations/0009_favorites.sql`.

## Who's eating
Settings > Household is the one list of who eats here (portion sizes, likes, children without a sign-in) and who can
sign in; the two are matched by name. Each night on the Week tab shows them as chips beside that night's guests; tap one
to leave them out. "Someone away?" marks a trip: pick the people, tap the first and last day. Dinner scales and the
grocery list follow, and a night with nobody eating is skipped. Likes nudge the weekly draft; avoid words still win.

## Search
The search boxes take plain language: "quick chicken we haven't made, no mushrooms", "favorites under an hour",
"tofu or chickpea dinner". The rules are in `src/core/search.ts` (no AI service). Leaving food out is a text match,
not a dietary guarantee, and time limits only find recipes that list a time.

## On a phone
The app installs to the home screen: Safari's Share > "Add to Home Screen" on iPhone, or "Install app" in Chrome's menu on
Android. It still needs a connection. On iPhone the installed app keeps its own sign-in, and emailed links open in Safari,
so sign in there with the emailed code or a password. Icons in `public/` are drawn from `public/favicon.svg`.

## Tags
Protein, cuisine, season and course tags are worked out from each recipe's title and ingredients as it is read
(`src/core/tags.ts`). They are not saved, so they never change hand-set or imported tags. A hand-set tag replaces
the automatic ones of the same kind, unless it is one of them.
On a recipe, tap a dashed tag to keep it or × to remove it. Settings > Tags renames, merges, deletes and switches
off tags; those choices are stored in the household settings.

## Supabase
1. Create a project, then run the files in `supabase/migrations/` in order in its SQL editor.
2. Authentication > URL Configuration: set the Site URL to where the app is hosted.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`), locally or in Vercel.

4. Sign-in email: Supabase's built-in sender only reaches the project team and sends 2 an hour, so set up
   Authentication > Emails > SMTP Settings. Then add `{{ .Token }}` to the "Magic link" and "Confirm signup"
   templates so people can type the code where a link would open in the wrong browser.
   "Use a password instead" needs no email; set a password for a user in the SQL editor.

The first person to sign in creates the household. To add a second person, add them under Settings, Household. Cook-mode timers do not yet alert with sound.

## Limits against abuse
`supabase/migrations/0010_abuse_limits.sql` limits link imports (60 an hour, 200 a day per person), AI agent requests
(600 an hour, 3,000 a day per household), rows and recipe text per household, and photo storage (250 MB; households
that existed when it ran get 1 GB). AI access tokens last 90 days. To give a household more photo space, run
`insert into household_limits values ('<household id>', 2147483648) on conflict (household_id) do update set photo_bytes = excluded.photo_bytes;`

For the sign-in CAPTCHA (Cloudflare Turnstile, free): create a widget for the app's hostname, set
`VITE_TURNSTILE_SITE_KEY` in Vercel and redeploy, update the iPhone app, and only then turn it on in Supabase under
Authentication > Bot and Abuse Protection with the secret key. Older builds of the iPhone app cannot sign in once it is on.

## Household members
With `supabase/migrations/0006_household_members.sql` run, no SQL is needed to add people: the household's creator
owns it and adds them under Settings, Household, by name and email. When they sign in with that address they are
asked whether to join (no invite email is sent, and new sign-ups must be allowed in Supabase). Joining on request
needs `0007_explicit_invites_and_limits.sql`, which also limits photo size and type and how much an account can store. The owner can remove people and others can
leave; the owner cannot be removed.

## New households
A household created from the web sees "Getting started" on Home until it hides it: add recipes (or the starter
dinners in `src/core/starter-recipes.ts`, written for this app), say who eats there, plan a week. Invites send no
email; the inviter copies a message from Settings, Household.

## Tests, error alerts and backups
GitHub runs the tests, lint and build on every pull request and on `main` (`.github/workflows/ci.yml`).

Error alerts use Sentry's free plan. Create a project, set `VITE_SENTRY_DSN` in Vercel and redeploy. Reports hold the
error and where in the code it happened; `src/core/scrub.ts` drops everything else. In Sentry, also turn on
Settings > Security & Privacy > "Prevent storing of IP addresses".

Backups run nightly from the private iOS repo, because this repo is public. Its `backup/README.md` has setup and restore steps.

## Privacy and accounts
The privacy policy and terms are `public/privacy.html` and `public/terms.html`. Settings has "Download my data" and
"Delete my account"; deleting needs `supabase/migrations/0011_delete_account.sql`.

## Adding recipes
"Add recipe" takes typed text or a link. Links are fetched by `api/import.ts` for signed-in users and read from the
page's schema.org data. Sites that refuse that use the "Save recipe" bookmark copied from the same screen.
Photos go through a connected AI agent, which needs migration `0004`.

Open a recipe and choose "Edit" to change it. Importing the same files again does not undo edits.

## Connect an AI agent
Add `<app URL>/api/mcp` as a remote MCP server in your agent. Agents with OAuth sign-in open the app, where you press
Allow (needs `supabase/migrations/0008_oauth.sql`). Others can send a token from Settings as
`Authorization: Bearer <token>`. The endpoint is `api/mcp.ts`, tools are in `server/tools.ts` and OAuth is in
`server/oauth.ts`. Apps register with Dynamic Client Registration; Client ID Metadata Documents are not supported.

## Re-importing
Re-import on a recipe reads its source link again and opens the result in the edit form. Ingredients, steps, servings and
time come from the page; title, tags, notes, rating and photos stay. For sites that refuse the link, open the page with
the "Save recipe" bookmark and choose "Update that recipe instead".
