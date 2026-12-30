import { useState, type FormEvent } from 'react';
import { draftFromRecipe, editRecipe, EMPTY_DRAFT, recipeFromDraft, type Draft } from './core/draft';
import { bookmarklet } from './core/recipe-page';
import { addTags, TagField } from './Tags';
import type { Recipe } from './core/types';

interface Props {
  initial: Draft | null; // from the "Save recipe" bookmark
  editing?: Recipe; // change this recipe instead of adding one
  existing: Recipe[];
  importUrl?: (url: string) => Promise<Draft>;
  onSave: (recipe: Recipe) => Promise<void>;
  onClose: () => void;
}

/** Add a recipe (from a link or typed in) or edit one; the person always reviews the text before it is saved. */
export function AddRecipe({ initial, editing, existing, importUrl, onSave, onClose }: Props) {
  const [d, setD] = useState<Draft>(() => (editing ? draftFromRecipe(editing) : initial ?? EMPTY_DRAFT));
  const [typedTag, setTypedTag] = useState('');
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const knownTags = [...new Set(existing.flatMap((r) => r.tags))].sort();
  const twin = d.sourceUrl && existing.find((r) => r.id !== editing?.id && r.sourceUrl === d.sourceUrl);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMsg('');
    try { await action(); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }

  const fetchLink = (e: FormEvent) => {
    e.preventDefault();
    run(async () => setD(await importUrl!(link.trim())));
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const done = { ...d, tags: addTags(d.tags, typedTag, knownTags) };
    run(() => onSave(editing ? editRecipe(editing, done) : recipeFromDraft(done)));
  };

  const field = (name: keyof Draft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>{label}<input {...props} value={d[name]} onChange={(e) => setD({ ...d, [name]: e.target.value })} /></label>
  );
  const area = (name: keyof Draft, label: string, rows: number) => (
    <label>{label}<textarea rows={rows} value={d[name]} onChange={(e) => setD({ ...d, [name]: e.target.value })} /></label>
  );

  return (
    <aside className="sheet">
      <div className="settings">
        <h3>{editing ? 'Edit recipe' : 'Add a recipe'}</h3>
        {importUrl && !editing && <>
          <form className="actions" onSubmit={fetchLink}>
            <input type="url" required placeholder="Paste a recipe link" value={link} onChange={(e) => setLink(e.target.value)} />
            <button disabled={busy}>Import</button>
          </form>
          <details>
            <summary>NYT Cooking, or a site that refuses</summary>
            <p>Make a bookmark in your browser and paste this as its address. Then, on a recipe page where you are signed in, open the bookmark. The recipe opens here to review.</p>
            <button type="button" onClick={() => navigator.clipboard.writeText(bookmarklet(location.origin)).then(() => setMsg('Copied.'))}>Copy “Save recipe” bookmark</button>
          </details>
        </>}
        <form className="settings" onSubmit={save}>
          {field('title', 'Title', { required: true })}
          {area('ingredients', 'Ingredients, one per line (start a section with ##)', 8)}
          {area('steps', 'Steps, one per line', 8)}
          {field('servings', 'Servings', { type: 'number', min: 0, step: 'any' })}
          {field('totalMinutes', 'Total minutes', { type: 'number', min: 0, step: 'any' })}
          <TagField value={d.tags} typed={typedTag} known={knownTags} onTyped={setTypedTag} onChange={(tags) => setD((p) => ({ ...p, tags }))} />
          <small>Protein, cuisine, season and course are also tagged automatically. A tag you add replaces the automatic one of that kind.</small>
          {field('sourceUrl', 'Source link', { type: editing?.sourceUrl && !/^https?:\/\/\S+$/i.test(editing.sourceUrl) ? 'text' : 'url' })}
          {area('notes', 'Notes', 3)}
          {twin && <p className="msg">You already have “{twin.title}” from this link.</p>}
          {msg && <p className="msg">{msg}</p>}
          <div className="actions">
            <button className="primary grow" disabled={busy || !d.title.trim()}>{editing ? 'Save changes' : 'Save recipe'}</button>
            <button type="button" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </aside>
  );
}
