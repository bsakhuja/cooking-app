import { useMemo, useState } from 'react';
import { recipeStatus, STATUS_LABEL, STATUS_ORDER } from './core/status';
import type { CookStatus, Recipe } from './core/types';
import { useStore } from './store';
import './index.css';

export default function App() {
  const st = useStore();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState<Recipe | null>(null);

  const tags = useMemo(() => [...new Set(st.recipes.flatMap((r) => r.tags))].sort(), [st.recipes]);
  const groups = useMemo(() => {
    const g: Record<CookStatus, Recipe[]> = { cooked: [], planned: [], 'not-cooked': [] };
    for (const r of st.recipes) {
      if (q && !r.title.toLowerCase().includes(q.toLowerCase())) continue;
      if (tag && !r.tags.includes(tag)) continue;
      g[recipeStatus(r, st.log, st.plan)].push(r);
    }
    return g;
  }, [st.recipes, st.log, st.plan, q, tag]);

  async function onFile(f?: File) {
    if (!f) return;
    try {
      const res = st.importCrouton(JSON.parse(await f.text()));
      setMsg(`Imported ${res.recipes.length}, ${res.duplicates} duplicates, ${res.skipped} skipped. ${res.warnings.slice(0, 3).join(' ')}`);
    } catch (e) {
      setMsg(`Could not read file as JSON: ${(e as Error).message}`);
    }
  }

  return (
    <main>
      <header>
        <h1>Recipes</h1>
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">All tags</option>
          {tags.map((t) => <option key={t}>{t}</option>)}
        </select>
        <label className="btn">Import Crouton file<input type="file" accept=".json,.crumb,application/json" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
        <button onClick={st.clearSamples}>Clear sample data</button>
      </header>
      {msg && <p className="msg">{msg}</p>}
      {STATUS_ORDER.map((s) => (
        <section key={s}>
          <h2>{STATUS_LABEL[s]} <span>{groups[s].length}</span></h2>
          <ul>
            {groups[s].map((r) => (
              <li key={r.id} onClick={() => setOpen(r)}>
                <b>{r.title}</b>
                <small>{[r.totalMinutes && `${r.totalMinutes} min`, r.sourceType, ...r.tags].filter(Boolean).join(' · ')}</small>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {open && (
        <aside onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <h3>{open.title}</h3>
            <p>Status: {STATUS_LABEL[recipeStatus(open, st.log, st.plan)]}</p>
            <button onClick={() => st.togglePlan(open.id)}>{st.plan.some((p) => p.recipeId === open.id) ? 'Remove from plan' : 'Add to plan'}</button>{' '}
            <button onClick={() => st.markCooked(open.id)}>Mark cooked (before app)</button>
            <LogForm people={st.people} onSave={(ratings) => { st.logCook(open.id, ratings); setOpen(null); }} />
            <h4>Ingredients</h4>
            <ul>{open.ingredients.map((i, n) => <li key={n}>{i.quantity} {i.name}</li>)}</ul>
            <h4>Steps</h4>
            <ol>{open.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
          </div>
        </aside>
      )}
    </main>
  );
}

function LogForm({ people, onSave }: { people: string[]; onSave: (r: Record<string, number>) => void }) {
  const [r, setR] = useState<Record<string, number>>({});
  return (
    <fieldset>
      <legend>Log a cook</legend>
      {people.map((p) => (
        <label key={p}>{p}{' '}
          <select value={r[p] ?? ''} onChange={(e) => setR({ ...r, [p]: Number(e.target.value) })}>
            <option value="">skip</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
          </select>{' '}
        </label>
      ))}
      <button onClick={() => onSave(Object.fromEntries(Object.entries(r).filter(([, v]) => v)))}>Save</button>
    </fieldset>
  );
}
