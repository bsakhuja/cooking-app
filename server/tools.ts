/** What the assistant can do. Each tool runs as the household token, so the database enforces the limits. */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { AUTO_NOTE, dueCooks } from '../src/core/autolog.js';
import { recipeFromDraft } from '../src/core/draft.js';
import { addDays, carryOver, DEFAULT_SETTINGS, isDinner, weekDates, weekStart, type Settings } from '../src/core/planner.js';
import { fullHome, homeOn, nobodyEating, notEating, roster } from '../src/core/eaters.js';
import { conflicts, extraPeople, guestsAt, guestLabel } from '../src/core/guests.js';
import { recipeStatus, stars } from '../src/core/status.js';
import { allTags } from '../src/core/tags.js';
import type { CookLogEntry, PlanSlot, Recipe } from '../src/core/types.js';
import { fromLog, fromRecipe, fromWeek, toLog, toRecipe, toSlot, toWeek } from '../src/data/rows.js';

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

async function all(db: SupabaseClient, table: string, columns: string, order: string): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(await db.from(table).select(columns).order(order).range(from, from + 999)) as unknown as any[];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

async function context(db: SupabaseClient) {
  const home = check(await db.from('households').select('id, settings').maybeSingle()) as { id: string; settings: Partial<Settings> } | null;
  if (!home) throw new Error('This access token is not valid. Create a new one in the app under Settings, Connect an AI agent.');
  const [log, plan, weeks] = await Promise.all([
    all(db, 'cook_log', '*', 'id').then((x) => x.map(toLog)),
    all(db, 'plan_slots', '*', 'date').then((x) => x.map(toSlot)),
    all(db, 'plan_weeks', '*', 'start_date').then((x) => x.map(toWeek)),
  ]);
  const settings: Settings = { ...DEFAULT_SETTINGS, ...home.settings };
  // Count dinners the app has not logged yet (nobody has opened it since). Nothing is written here.
  // "Today" is taken 12 hours behind UTC so a US evening never counts tonight's dinner.
  const today = new Date(Date.now() - 12 * 3600_000).toISOString().slice(0, 10);
  const due = dueCooks(plan, log, settings, weeks.flatMap((w) => w.dinnersOut), today)
    .map((d) => ({ ...d, id: `auto-${d.recipeId}-${d.date}`, ratings: {}, notes: AUTO_NOTE }));
  return { id: home.id, settings, log: [...log, ...due] as CookLogEntry[], plan: plan as PlanSlot[] };
}

const summary = (r: Recipe, log: CookLogEntry[], plan: PlanSlot[], settings: Settings) => {
  const cooks = log.filter((e) => e.recipeId === r.id);
  return {
    id: r.id, title: r.title, status: recipeStatus(r, log, plan), tags: allTags(r, settings.tagRules), source: r.sourceType,
    rating: stars(r, log), favorite: r.favorite, minutes: r.totalMinutes, lastCooked: cooks.map((e) => e.date).sort().at(-1),
  };
};

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function buildServer(db: SupabaseClient): McpServer {
  const server = new McpServer({ name: 'simmer-and-fig', title: 'Simmer & Fig', version: '1.0.0' }, {
    instructions:
      'Meal planning for one household. To plan a week: call get_week, then search_recipes (dinners_only) and ' +
      'get_recipe to check ingredients against the dietary rules, then save_draft_week. Honor avoid words and ' +
      'preferred proteins, lean toward what those eating that night like without repeating one favorite all week, keep each guest night clear of what those guests avoid, carry over unmade dinners, do not repeat recently cooked ones, and give a one-line ' +
      'reason per pick. Plan nothing on nobodyHome dates, and size picks to how many are eating. Drafts change nothing until a person approves them in the app. ' +
      'To add a recipe from a photo or pasted text, use save_recipe.',
  });

  server.registerTool('get_week', {
    description: 'Household planning settings plus one week: approved dinners, any draft, guest nights (who is coming and what they avoid), who in the household eats and which nights some are left out, dinners out, leftover nights (plan no dinner on those), unmade carry-overs and recent cooks.',
    inputSchema: { start: date.describe('Any date in the week, YYYY-MM-DD. Weeks start on Monday.') },
    annotations: { readOnlyHint: true },
  }, async (args) => {
    const start = weekStart(args.start);
    const { settings, log, plan } = await context(db);
    const row = check(await db.from('plan_weeks').select('*').eq('start_date', start).maybeSingle());
    const dates = weekDates(start);
    const carried = carryOver(start, plan, log);
    const ids = [...new Set([...carried, ...plan.filter((s) => dates.includes(s.date)).map((s) => s.recipeId)])];
    const rows = ids.length ? (check(await db.from('recipes').select('id, title').in('id', ids)) as { id: string; title: string }[]) : [];
    const titles = new Map(rows.map((r) => [r.id, r.title]));
    const named = (id: string) => ({ id, title: titles.get(id) });
    const { notDinner: _ids, tagRules: _tags, guests: _profiles, eaters: _eaters, ...rules } = settings;
    const week = row ? toWeek(row) : { guests: '', dinnersOut: [], draft: null };
    return json({
      start, dates, settings: rules, guests: week.guests,
      guestNights: Object.entries(week.guestNights ?? {}).map(([day, night]) => ({
        date: day, extraPeople: extraPeople(night, settings), who: guestLabel(night, settings),
        avoid: [...new Set(guestsAt(night, settings).flatMap((g) => g.avoid))],
        likes: guestsAt(night, settings).flatMap((g) => (g.likes?.length ? [{ name: g.name, likes: g.likes }] : [])),
      })),
      household: roster(settings).map((e) => ({ name: e.name, portion: e.portion, likes: e.likes })), householdPortions: fullHome(settings),
      partNights: dates.filter((d) => notEating(d, week, settings).length).map((d) => ({
        date: d, notEating: notEating(d, week, settings).map((e) => e.name), portionsAtHome: homeOn(d, week, settings),
      })),
      nobodyHome: dates.filter((d) => nobodyEating(d, week, settings)),
      dinnersOut: week.dinnersOut, leftoverNights: Object.keys(week.leftovers ?? {}), draft: week.draft,
      approved: plan.filter((s) => dates.includes(s.date)).map((s) => ({ date: s.date, meal: s.meal, ...named(s.recipeId) })),
      carryOver: carried.map(named),
      cookedSince: log.filter((e) => e.date >= addDays(start, -7 * settings.excludeWeeks)).map((e) => ({ id: e.recipeId, date: e.date, ratings: e.ratings, notes: e.notes })),
    });
  });

  server.registerTool('search_recipes', {
    description: 'Search the recipe library. Returns compact summaries, at most 100 per call; page with offset.',
    inputSchema: {
      query: z.string().optional().describe('Words that must all appear in the title, tags or ingredients'),
      title: z.string().optional().describe('Text that must appear in the title'),
      status: z.enum(['cooked', 'planned', 'not-cooked']).optional(),
      dinners_only: z.boolean().optional().describe('Drop desserts, sides and the like, and anything with an avoided word'),
      offset: z.number().int().min(0).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    },
    annotations: { readOnlyHint: true },
  }, async ({ query, title, status, dinners_only, offset = 0, limit = 50 }) => {
    const { settings, log, plan } = await context(db);
    const recipes = (await all(db, 'recipes', '*', 'id')).map(toRecipe);
    const words = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    const found = recipes.filter((r) => {
      const hay = `${r.title} ${allTags(r, settings.tagRules).join(' ')} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
      return words.every((w) => hay.includes(w)) &&
        (!title || r.title.toLowerCase().includes(title.toLowerCase())) &&
        (!status || recipeStatus(r, log, plan) === status) &&
        (!dinners_only || isDinner(r, settings));
    }).sort((a, b) => a.title.localeCompare(b.title));
    return json({ total: found.length, offset, recipes: found.slice(offset, offset + limit).map((r) => summary(r, log, plan, settings)) });
  });

  server.registerTool('get_recipe', {
    description: 'Full ingredients, steps and notes for up to 10 recipes.',
    inputSchema: { ids: z.array(z.string()).min(1).max(10) },
    annotations: { readOnlyHint: true },
  }, async ({ ids }) => {
    await context(db);
    return json((check(await db.from('recipes').select('*').in('id', ids)) as any[]).map(toRecipe));
  });

  server.registerTool('save_draft_week', {
    description: 'Save a draft of dinners for one week, replacing any earlier draft. A person must approve it in the app.',
    inputSchema: {
      start: date,
      dinners: z.array(z.object({ date, recipe_id: z.string(), reason: z.string().max(200) })).min(1).max(14),
    },
  }, async (args) => {
    const start = weekStart(args.start);
    const { id, settings } = await context(db);
    const outside = args.dinners.filter((d) => !weekDates(start).includes(d.date));
    if (outside.length) throw new Error(`These dates are outside the week of ${start}: ${outside.map((d) => d.date).join(', ')}`);
    const wanted = [...new Set(args.dinners.map((d) => d.recipe_id))];
    const found = (check(await db.from('recipes').select('*').in('id', wanted)) as any[]).map(toRecipe);
    const known = new Set(found.map((r) => r.id));
    const unknown = wanted.filter((x) => !known.has(x));
    if (unknown.length) throw new Error(`Unknown recipe ids: ${unknown.join(', ')}`);
    const row = check(await db.from('plan_weeks').select('*').eq('start_date', start).maybeSingle());
    const week = row ? toWeek(row) : { guests: '', dinnersOut: [], draft: null };
    const draft = args.dinners.map((d) => ({ date: d.date, recipeId: d.recipe_id, reason: d.reason }));
    const empty = args.dinners.filter((d) => nobodyEating(d.date, week, settings));
    if (empty.length) throw new Error(`Nothing saved. Nobody is eating at home on: ${empty.map((d) => d.date).join(', ')}`);
    const clashes = args.dinners.flatMap((d) =>
      conflicts(found.find((r) => r.id === d.recipe_id)!, guestsAt(week.guestNights?.[d.date], settings))
        .map((c) => `${d.date}: ${c}`));
    if (clashes.length) throw new Error(`Nothing saved. Pick other recipes for these guest nights: ${clashes.join('; ')}`);
    check(await db.from('plan_weeks').upsert(fromWeek(start, { ...week, draft }, false, id)));
    return json({ saved: draft.length, week: start, next: 'Open the app, go to Week, review the draft and approve it.' });
  });

  server.registerTool('save_recipe', {
    description: 'Add a new recipe to the library, for example one read from a photo or pasted text. Copy the source faithfully, ' +
      'say what you could not read, and save only after the person has seen it. It cannot change or delete recipes.',
    inputSchema: {
      title: z.string().trim().min(1).max(200),
      ingredients: z.array(z.string().max(500)).max(100).describe('One per entry, amount first. "## Name" starts a section.'),
      steps: z.array(z.string().max(4000)).max(100).describe('One per entry. "## Name" starts a section.'),
      servings: z.number().positive().optional(),
      total_minutes: z.number().positive().optional(),
      tags: z.array(z.string().max(50)).max(20).optional(),
      source_url: z.url().max(2000).optional(),
      source_name: z.string().max(200).optional().describe('Book, person or site it came from'),
      notes: z.string().max(4000).optional(),
      allow_duplicate: z.boolean().optional(),
    },
  }, async (a) => {
    const { id } = await context(db);
    const oneLine = (x: string) => x.replace(/\s*\n\s*/g, ' ');
    const recipe = recipeFromDraft({
      title: a.title, sourceUrl: a.source_url ?? '', sourceName: a.source_name ?? '', notes: a.notes ?? '',
      servings: String(a.servings ?? ''), totalMinutes: String(a.total_minutes ?? ''), tags: (a.tags ?? []).join(','),
      ingredients: a.ingredients.map(oneLine).join('\n'), steps: a.steps.map(oneLine).join('\n'),
    });
    if (!a.allow_duplicate) {
      const same = (await all(db, 'recipes', 'id, title, source_url', 'id')).find((r) =>
        r.title.trim().toLowerCase() === recipe.title.toLowerCase() || (recipe.sourceUrl && r.source_url === recipe.sourceUrl));
      if (same) throw new Error(`"${same.title}" is already in the library. Pass allow_duplicate to add another.`);
    }
    // Only the columns the access token may write.
    const { rating: _r, marked_cooked: _m, photo_count: _p, ...row } = fromRecipe(recipe, id);
    const res = await db.from('recipes').insert(row);
    if (res.error?.code === '42501') throw new Error('The database does not allow this yet: run migration 0004_claude_add_recipes.sql.');
    check(res);
    return json({ saved: { id: recipe.id, title: recipe.title } });
  });

  server.registerTool('log_cook', {
    description: 'Record that a dish was cooked. Only when the person says they cooked it.',
    inputSchema: {
      recipe_id: z.string(), date,
      ratings: z.record(z.string(), z.number().int().min(1).max(5)).optional().describe('1-5 by person name'),
      notes: z.string().max(2000).optional(),
    },
  }, async (args) => {
    const { id } = await context(db);
    const entry = { id: crypto.randomUUID(), recipeId: args.recipe_id, date: args.date, ratings: args.ratings ?? {}, notes: args.notes };
    check(await db.from('cook_log').insert(fromLog(entry, id)));
    return json({ logged: entry });
  });

  return server;
}
