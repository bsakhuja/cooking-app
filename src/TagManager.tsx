import { useMemo, useState } from 'react';
import { deleteTag, renameTag, setAuto, tagCounts, type TagChange } from './core/tag-edit';
import { AUTO_TAGS, autoTags, tagName } from './core/tags';
import type { Store } from './store';

const recipes = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'recipe' : 'recipes'}`;
// The planner leaves recipes with these hand-set tags out of dinners.
const KEPT_OUT = ['dessert', 'breakfast', 'side', 'beverage', 'bread'];

export function TagManager({ st }: { st: Store }) {
  const rules = st.settings.tagRules ?? {};
  const [find, setFind] = useState('');
  const [editing, setEditing] = useState<{ tag: string; to: string | null; confirm: boolean } | null>(null); // to: null deletes
  const [busy, setBusy] = useState(false);
  const counts = useMemo(() => tagCounts(st.recipes, st.settings.tagRules), [st.recipes, st.settings.tagRules]);
  // How many each rule would add if it were on.
  const autoCounts = useMemo(() => {
    const n = new Map<string, number>();
    const on = { ...st.settings.tagRules, off: [] };
    for (const r of st.recipes) for (const t of autoTags(r, on)) n.set(t.toLowerCase(), (n.get(t.toLowerCase()) ?? 0) + 1);
    return n;
  }, [st.recipes, st.settings.tagRules]);

  const count = (tag: string) => counts.find((c) => c.tag.toLowerCase() === tag.toLowerCase())?.count ?? 0;
  const apply = async (change: TagChange) => {
    setBusy(true);
    await st.changeTags(change);
    setBusy(false);
    setEditing(null);
  };

  return (
    <div className="settings tag-manager">
      <h2>Tags</h2>
      <small>Automatic tags are worked out from titles and ingredients, so some are wrong. Fix one recipe from its page, or change a tag everywhere here.</small>
      <details>
        <summary>Edit tags ({counts.length})</summary>
        <input type="search" aria-label="Find a tag" placeholder="Find a tag" value={find} onChange={(e) => setFind(e.target.value)} />
        <ul>
          {counts.filter((c) => c.tag.toLowerCase().includes(find.toLowerCase())).map(({ tag, count: n }) => {
            const e = editing?.tag === tag ? editing : null;
            const to = e?.to?.trim() ?? '';
            const merges = to && to.toLowerCase() !== tag.toLowerCase() ? count(to) : 0;
            return (
              <li key={tag}>
                <div className="actions">
                  <span className="grow">{tag} <small>{n}</small></span>
                  <button type="button" onClick={() => setEditing({ tag, to: tag, confirm: false })}>Rename</button>
                  <button type="button" onClick={() => setEditing({ tag, to: null, confirm: true })}>Delete</button>
                </div>
                {e && !e.confirm && (
                  <form className="actions" onSubmit={(ev) => { ev.preventDefault(); if (to && to !== tag) setEditing({ ...e, confirm: true }); }}>
                    <input autoFocus aria-label={`New name for ${tag}`} value={e.to ?? ''} onChange={(ev) => setEditing({ ...e, to: ev.target.value })} />
                    <button className="primary">Next</button>
                    <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                  </form>
                )}
                {e?.confirm && (
                  <div className="msg">
                    <p>
                      {e.to === null
                        ? `Delete “${tag}” from ${recipes(n)}? It will also stop being added automatically. This cannot be undone.`
                        : `Rename “${tag}” to “${to}” on ${recipes(n)}?${merges ? ` It merges with “${to}”, on ${recipes(merges)}, and they cannot be split again.` : ''}`}
                      {KEPT_OUT.includes(tag.toLowerCase()) && ' The planner uses this tag to keep recipes out of dinners, so they may start being suggested.'}
                    </p>
                    <div className="actions">
                      <button type="button" className="primary" disabled={busy} onClick={() => apply(e.to === null ? deleteTag(st.recipes, rules, tag) : renameTag(st.recipes, rules, tag, to))}>
                        {busy ? 'Saving…' : e.to === null ? 'Delete' : 'Rename'}
                      </button>
                      <button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </details>
      <details>
        <summary>Automatic tags</summary>
        <small>Untick one to stop adding it. Tags you set yourself stay.</small>
        {AUTO_TAGS.map((a) => (
          <label key={a} className="check">
            <input type="checkbox" checked={!rules.off?.includes(a.toLowerCase())} onChange={(ev) => st.saveSettings({ ...st.settings, tagRules: setAuto(rules, a, ev.target.checked) })} />
            {tagName(a, rules)} <small>{autoCounts.get(tagName(a, rules).toLowerCase()) ?? 0}</small>
          </label>
        ))}
      </details>
    </div>
  );
}
