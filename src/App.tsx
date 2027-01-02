import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { recipeStatus, stars, STATUS_LABEL, STATUS_ORDER } from './core/status';
import type { CookStatus, Recipe } from './core/types';
import { allTags, autoMatches } from './core/tags';
import { describeQuery, search } from './core/search';
import { sortRecipes, SORTS, type Sort } from './core/sort';
import { SearchInput } from './SearchInput';
import { removeAuto, restoreAuto, tagCounts } from './core/tag-edit';
import { TagManager } from './TagManager';
import { today, useStore } from './store';
import { CookMode, IngredientList, WeightNote } from './CookMode';
import { stepGroups } from './core/cook';
import { shrink } from './data/photos';
import { Photos } from './Photos';
import { supabase, type Remote } from './data/supabase';
import { Account } from './Account';
import { WeekView } from './Week';
import { SettingsForm } from './SettingsForm';
import { Connect } from './Connect';
import { Household } from './Household';
import { Groceries } from './Groceries';
import { AddRecipe } from './AddRecipe';
import { CookHistory, HistoryView, RatePrompt, type Rating } from './History';
import { draftFromHash } from './core/recipe-page';
import { recipesInFile } from './core/recipe-file';
import { draftFromRecipe, refreshDraft, type Draft } from './core/draft';
import { byWeight, convertText, usesUsUnits } from './core/units';
import { UnitSelect, useUnits } from './UnitSelect';
import { forgetThumb, Icon, Thumb, type IconName } from './ui';
import { Loading } from './Loading';
import { Appearance } from './Appearance';
import { nightLabel } from './core/upcoming';
import { AddToPlan } from './AddToPlan';
import { nextScaledMeal } from './core/servings';
import { GuestList } from './Guests';
import { roster } from './core/eaters';
import { likedBy, likeNote } from './core/likes';
import { dismissRating, HomeView } from './Home';

const TABS = ['Home', 'Library', 'Week', 'Groceries', 'History', 'Settings'] as const;
const TAB_NAME: Record<(typeof TABS)[number], IconName> = { Home: 'Home', Library: 'Recipes', Week: 'Week', Groceries: 'Groceries', History: 'History', Settings: 'Settings' };
// Read once at load: the "Save recipe" bookmark hands the recipe over in the address.
const bookmarked = draftFromHash(location.hash);

export default function App({ api, people }: { api?: Remote; people?: string[] }) {
  const st = useStore(api, people);
  const [units, setUnits] = useUnits();
  const [cooking, setCooking] = useState<Recipe | null>(null);
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [only, setOnly] = useState<CookStatus | ''>('');
  const [favs, setFavs] = useState(false);
  // Remembered on this device.
  const [sort, setSort] = useState<Sort>(() => {
    try {
      const saved = localStorage.getItem('sort');
      return saved && saved in SORTS ? (saved as Sort) : 'name';
    } catch { return 'name'; }
  });
  const chooseSort = (next: Sort) => {
    setSort(next);
    try { localStorage.setItem('sort', next); } catch { /* private mode: keep it for this visit */ }
  };
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Recipe | null>(null);
  const [rating, setRating] = useState<Rating | null>(null);
  const [planning, setPlanning] = useState<Recipe | null>(null);
  const [view, setView] = useState<(typeof TABS)[number]>('Home');
  const [weekShown, setWeekShown] = useState<string>(); // the week to open on, when Home sends you there
  const [adding, setAdding] = useState(!!bookmarked);
  const [prefill, setPrefill] = useState(bookmarked);
  useEffect(() => {
    if (bookmarked) history.replaceState(null, '', location.pathname);
  }, []);
  const [editing, setEditing] = useState<Recipe | null>(null);
  // A re-import is an edit that starts from the source page's text, so nothing changes until it is saved.
  const [fresh, setFresh] = useState<Draft | null>(null);
  const [importing, setImporting] = useState('');
  const [importNote, setImportNote] = useState<{ id: string; text: string } | null>(null);
  const openId = useRef('');
  useEffect(() => { openId.current = open?.id ?? ''; });
  const closeEdit = (shown: Recipe) => { setEditing(null); setFresh(null); setOpen(shown); };
  const review = (recipe: Recipe, page: Draft) => { setFresh(refreshDraft(recipe, page)); setEditing(recipe); setOpen(null); };
  async function reimport(recipe: Recipe) {
    setImporting(recipe.id);
    setImportNote(null);
    try {
      const page = await api!.importUrl(recipe.sourceUrl!);
      // Closing the recipe or opening another while the page loads drops the re-import.
      if (openId.current === recipe.id) {
        if (JSON.stringify(refreshDraft(recipe, page)) === JSON.stringify(draftFromRecipe(recipe))) setImportNote({ id: recipe.id, text: 'Already matches the source page.' });
        else review(recipe, page);
      }
    } catch (e) {
      setImportNote({ id: recipe.id, text: (e as Error).message });
    }
    setImporting('');
  }
  const closeAdd = () => { setAdding(false); setPrefill(null); };

  const rules = st.settings.tagRules;
  const tags = useMemo(() => tagCounts(st.recipes, rules).map((c) => c.tag), [st.recipes, rules]);
  // A renamed or deleted tag no longer filters anything.
  const picked = useMemo(() => chosen.filter((t) => tags.includes(t)), [chosen, tags]);
  const groups = useMemo(() => {
    const g: Record<CookStatus, Recipe[]> = { cooked: [], planned: [], 'not-cooked': [] };
    for (const { recipe: r } of search(st.recipes, q, { log: st.log, plan: st.plan, settings: st.settings, today: today() })) {
      if (favs && !r.favorite) continue;
      // Every chosen tag has to be there.
      const mine = picked.length ? allTags(r, rules).map((t) => t.toLowerCase()) : [];
      if (!picked.every((t) => mine.includes(t.toLowerCase()))) continue;
      g[recipeStatus(r, st.log, st.plan)].push(r);
    }
    for (const s of STATUS_ORDER) g[s] = sortRecipes(g[s], sort, st.log);
    return g;
  }, [st.recipes, st.log, st.plan, st.settings, rules, q, picked, favs, sort]);
  const understood = describeQuery(q);

  const now = today();
  const scaledMeal = (r: Recipe) => nextScaledMeal(r, now, st.weeks, st.plan, st.settings);
  const openScaled = open ? scaledMeal(open) : undefined;
  const everyone = [...roster(st.settings), ...(st.settings.guests ?? [])];

  // Some apps export one file per recipe, so accept many at once and read them one by one.
  async function onFiles(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    try {
      await runImport(files);
    } finally {
      setBusy(false);
    }
  }

  // Two passes, so recipes are saved before the slow photo step and memory stays flat.
  async function runImport(files: File[]) {
    const parsed: unknown[] = [];
    let unreadable = 0;
    for (const [n, f] of files.entries()) {
      if (n % 50 === 0) setMsg(`Reading ${n} of ${files.length}…`);
      try {
        for (const item of await recipesInFile(f)) {
          const { images: _images, sourceImage: _sourceImage, ...rest } = item; // free the photo data early
          parsed.push(rest);
        }
      } catch {
        unreadable++;
      }
    }
    try {
      const res = await st.importCrouton(parsed);
      const summary = `Imported ${res.recipes.length}, ${res.duplicates} duplicates, ${res.skipped + unreadable} skipped.`;
      const { added, failed } = await importPhotos(files, [...st.recipes, ...res.recipes], summary);
      setMsg(`${summary} Added photos to ${added} recipes.${failed ? ` ${failed} photos failed; import the same files again to retry.` : ''}`);
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  }

  // Photos go to recipes that have none yet, matched on the id from the file, so a re-run resumes where it stopped.
  async function importPhotos(files: File[], recipes: Recipe[], summary: string) {
    const need = new Set(recipes.filter((r) => !r.photoCount).map((r) => r.id));
    let pending = new Map<string, number>();
    let added = 0;
    let failed = 0;
    for (const [n, f] of files.entries()) {
      if (n % 10 === 0) setMsg(`${summary} Adding photos, ${n} of ${files.length} files…`);
      try {
        for (const item of await recipesInFile(f)) {
          if (!need.has(item.uuid) || !item.images?.length) continue;
          for (const [i, image] of (item.images as string[]).entries()) await st.photos.put(item.uuid, i, await shrink(image));
          need.delete(item.uuid);
          pending.set(item.uuid, item.images.length);
          added++;
        }
      } catch {
        failed++;
      }
      if (pending.size >= 50) {
        await st.addPhotoCounts(pending);
        pending = new Map();
      }
    }
    await st.addPhotoCounts(pending);
    return { added, failed };
  }

  return (
    <main>
      <nav className="tabs">
        <span className="brand">Simmer <i>&amp;</i> Fig</span>
        {TABS.map((t) => <button key={t} aria-current={view === t ? 'page' : undefined} onClick={() => { setWeekShown(undefined); setView(t); window.scrollTo(0, 0); }}><Icon name={TAB_NAME[t]} />{TAB_NAME[t]}</button>)}
      </nav>
      {view === 'Library' && <header className="library-head">
        <h1>Recipes</h1>
        {!st.loading && <button className="primary add" onClick={() => setAdding(true)}>Add recipe</button>}
        <div className="head-actions">
          {st.local && <button onClick={st.clearSamples}>Clear sample data</button>}
        </div>
        <div className="search">
          <SearchInput value={q} onChange={setQ} />
          {understood.length > 0 && <p className="dim understood" role="status">Showing: {understood.join(' · ')}</p>}
        </div>
        <div className="chips">
          <button aria-pressed={!only} onClick={() => setOnly('')}>All</button>
          {STATUS_ORDER.map((s) => <button key={s} aria-pressed={only === s} onClick={() => setOnly(s)}>{STATUS_LABEL[s]}</button>)}
          <button aria-pressed={favs} onClick={() => setFavs(!favs)}>♥ Favorites</button>
          <select aria-label="Filter by tag" value="" onChange={(e) => setChosen([...picked, e.target.value])}>
            <option value="" disabled>{picked.length ? 'Add a tag' : 'Tags'}</option>
            {tags.filter((t) => !picked.includes(t)).map((t) => <option key={t}>{t}</option>)}
          </select>
          {picked.map((t) => <button key={t} aria-pressed aria-label={`Remove the ${t} filter`} onClick={() => setChosen(picked.filter((x) => x !== t))}>{t} ×</button>)}
          <select className="sort" aria-label="Sort recipes" value={sort} onChange={(e) => chooseSort(e.target.value as Sort)}>
            {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
      </header>}
      {msg && <p className="msg">{msg}</p>}
      {st.error && <p className="msg">{st.error}</p>}
      {st.loading && !st.error && <Loading />}
      {!st.loading && view === 'Home' && <HomeView st={st} onOpen={setOpen} onCook={setCooking} onRate={setRating}
        onWeek={(start) => { setWeekShown(start); setView('Week'); window.scrollTo(0, 0); }} onAdd={() => setAdding(true)}
        onSettings={() => { setView('Settings'); window.scrollTo(0, 0); }} />}
      {!st.loading && view === 'Week' && <WeekView st={st} from={weekShown} onOpen={setOpen} />}
      {!st.loading && view === 'Groceries' && <Groceries st={st} store={api?.grocery} />}
      {!st.loading && view === 'History' && <HistoryView st={st} onOpen={setOpen} />}
      {!st.loading && view === 'Settings' && <Appearance />}
      {!st.loading && view === 'Settings' && <SettingsForm settings={st.settings} onSave={st.saveSettings} />}
      {!st.loading && view === 'Settings' && <Household st={st} api={api?.household} />}
      {!st.loading && view === 'Settings' && <GuestList st={st} />}
      {!st.loading && view === 'Settings' && <TagManager st={st} />}
      {!st.loading && view === 'Settings' && api && <Connect addToken={api.addToken} revokeTokens={api.revokeTokens} />}
      {!st.loading && view === 'Settings' && api && supabase && <Account db={supabase} />}
      {!st.loading && view === 'Library' && <>
        {STATUS_ORDER.filter((s) => !only || s === only).map((s) => (
          <section key={s} className="shelf">
            <h2>{STATUS_LABEL[s]} <span>{groups[s].length}</span></h2>
            <ul className="grid">
              {groups[s].map((r) => (
                <li key={r.id}>
                  <button className="card" onClick={() => setOpen(r)}>
                    <span className="pic">
                      <Thumb store={st.photos} id={r.id} title={r.title} count={r.photoCount} />
                      {s === 'planned' ? <span className="badge hot">Planned</span> : stars(r, st.log) ? <span className="badge">★ {stars(r, st.log)}</span> : null}
                      {r.favorite && <span className="heart" role="img" aria-label="Favorite">♥</span>}
                    </span>
                    <b>{r.title}</b>
                    <small>{[r.totalMinutes && `${r.totalMinutes} min`, r.sourceType, ...allTags(r, rules)].filter(Boolean).join(' · ')}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </>}
      {open && (
        <aside className="sheet" onClick={() => setOpen(null)}>
          <div className="recipe" onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setOpen(null)}>Close</button>
            <div className="recipe-main">
              <div className="photos">
                <Photos
                  key={open.id} store={st.photos} recipeId={open.id} count={open.photoCount ?? 0}
                  onCount={async (n) => {
                    forgetThumb(st.photos, open.id);
                    await st.addPhotoCounts(new Map([[open.id, n]]));
                    setOpen((o) => (o?.id === open.id ? { ...o, photoCount: n } : o));
                  }}
                />
              </div>
              <div className="title-row">
                <h3>{open.title}</h3>
                <button type="button" className="fav" aria-label="Favorite" aria-pressed={!!open.favorite}
                  onClick={() => { st.setFavorite(open.id, !open.favorite); setOpen({ ...open, favorite: !open.favorite }); }}>{open.favorite ? '♥' : '♡'}</button>
              </div>
              <p className="pills">
                {[STATUS_LABEL[recipeStatus(open, st.log, st.plan)], open.totalMinutes && `${open.totalMinutes} min`, open.servings && `Serves ${open.servings}`, stars(open, st.log) && `★ ${stars(open, st.log)}`, ...open.tags]
                  .filter(Boolean).map((x, n) => <span key={n}>{x}</span>)}
                {autoMatches(open, rules).map(({ rule, tag }) => (
                  <span key={rule} className="auto">
                    <button type="button" aria-label={`Keep tag ${tag}`} title="Keep this tag" onClick={() => {
                      const kept = [...open.tags, tag];
                      st.changeTags({ recipes: [{ id: open.id, tags: kept }] });
                      setOpen({ ...open, tags: kept });
                    }}>+ {tag}</button>
                    <button type="button" aria-label={`Remove tag ${tag}`} title="Remove this tag" onClick={() => st.saveSettings({ ...st.settings, tagRules: removeAuto(rules ?? {}, open.id, rule) })}>×</button>
                  </span>
                ))}
              </p>
              {likedBy(open, everyone, st.settings).length > 0 && <p className="likes">♥ {likeNote(likedBy(open, everyone, st.settings))}</p>}
              {(autoMatches(open, rules).length > 0 || !!rules?.removed?.[open.id]) && (
                <p className="tag-note">
                  {autoMatches(open, rules).length > 0 && 'Dashed tags are automatic and can be wrong. Tap one to keep it, or × to remove it.'}
                  {rules?.removed?.[open.id] && <button type="button" className="link" onClick={() => st.saveSettings({ ...st.settings, tagRules: restoreAuto(rules, open.id) })}>Restore removed tags</button>}
                </p>
              )}
              <div className="actions">
                <button className="primary grow" onClick={() => { setCooking(open); setOpen(null); }}>Start cooking</button>
                <button onClick={() => setPlanning(open)}>Add to meal plan</button>
                <button onClick={() => { setRating({ recipe: open, cooked: true }); }}>I cooked this</button>
                <button onClick={() => { setEditing(open); setOpen(null); }}>Edit</button>
                <button onClick={() => {
                  if (confirm(`Delete “${open.title}”? Its photos, ratings, cook history and planned nights go too. This can’t be undone.`))
                    st.deleteRecipe(open).then(() => setOpen(null), (e: Error) => setImportNote({ id: open.id, text: `Not deleted: ${e.message}` }));
                }}>Delete</button>
                {api && /^https?:/.test(open.sourceUrl ?? '') && <button disabled={!!importing} onClick={() => reimport(open)}>{importing === open.id ? 'Re-importing…' : 'Re-import'}</button>}
                {open.markedCooked
                  ? <button onClick={() => { st.markCooked(open.id, false); setOpen({ ...open, markedCooked: false }); }}>Undo “made before”</button>
                  : !st.log.some((e) => e.recipeId === open.id) && <button onClick={() => {
                      st.markCooked(open.id, true);
                      setOpen({ ...open, markedCooked: true });
                      setRating({ recipe: open, cooked: false });
                    }}>I’ve made this before</button>}
              </div>
              {importNote?.id === open.id && <p className="msg" role="status">{importNote.text}</p>}
              <CookHistory st={st} recipeId={open.id} />
            </div>
            <div className="recipe-text">
              <div className="step-head"><h4>Ingredients</h4><UnitSelect units={units} onChange={setUnits} /></div>
              {openScaled && <p className="msg">Scaled to make {Math.round(openScaled.makes * 10) / 10}: {nightLabel(openScaled.date, now)}{openScaled.label && `, ${openScaled.label}`}.</p>}
              <IngredientList items={open.ingredients} factor={openScaled?.factor} units={units} />
              {byWeight(units) && <WeightNote />}
              <h4>Steps</h4>
              {stepGroups(open.steps).map((group) => (
                <Fragment key={group.first}>
                  {group.section && <h5>{group.section}</h5>}
                  <ol className="steps" style={{ counterReset: `step ${group.first}` }}>
                    {group.texts.map((text, n) => <li key={n}>{convertText(text, units, usesUsUnits([...open.ingredients.map((i) => i.quantity), ...open.steps]))}</li>)}
                  </ol>
                </Fragment>
              ))}
              {open.notes && <><h4>Notes</h4><p>{open.notes}</p></>}
              {open.sourceUrl && /^https?:/.test(open.sourceUrl) && <p><a href={open.sourceUrl} target="_blank" rel="noreferrer">Original recipe</a></p>}
            </div>
          </div>
        </aside>
      )}
      {planning && <AddToPlan st={st} recipe={planning} onClose={() => setPlanning(null)} />}
      {adding && !st.loading && <AddRecipe
        initial={prefill} existing={st.recipes} importUrl={api?.importUrl} onClose={closeAdd}
        onFiles={busy ? undefined : (files) => { closeAdd(); setView('Library'); onFiles(files); }}
        onUpdate={(recipe, page) => { closeAdd(); review(recipe, page); }}
        onSave={async (r) => { await st.addRecipe(r); closeAdd(); setOpen(r); }}
      />}
      {editing && <AddRecipe
        key={editing.id} initial={fresh} editing={editing} existing={st.recipes} onClose={() => closeEdit(editing)}
        onSave={async (r) => { await st.updateRecipe(r); closeEdit(r); }}
      />}
      {cooking && <CookMode recipe={cooking} scale={scaledMeal(cooking)?.factor} units={units} onUnits={setUnits} onClose={() => setCooking(null)} onDone={() => { setRating({ recipe: cooking, cooked: true }); setCooking(null); }} />}
      {rating && <RatePrompt
        rating={rating} people={st.people} onClose={() => setRating(null)}
        onNotCooked={rating.entry && (() => { st.removeLog(rating.entry!.id); setRating(null); })}
        onCooked={(ratings, date) => {
          if (!rating.entry) st.logCook(rating.recipe.id, ratings, date);
          else if (Object.keys(ratings).length) st.rateCook(rating.entry, ratings, date);
          else dismissRating(rating.entry.id);
          setRating(null);
        }}
        onStars={(n, date) => {
          const id = rating.recipe.id;
          if (n) st.rate(id, n);
          // With a date, the history entry replaces the undated "made before" mark.
          if (date) { st.logCook(id, {}, date); st.markCooked(id, false); }
          setOpen((o) => (o?.id === id ? { ...o, rating: n || o.rating, markedCooked: date ? false : o.markedCooked } : o));
          setRating(null);
        }}
      />}
    </main>
  );
}
