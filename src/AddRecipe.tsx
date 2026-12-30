import { useState, type FormEvent } from 'react';
import { EMPTY_DRAFT, recipeFromDraft, type Draft } from './core/draft';
import { bookmarklet } from './core/recipe-page';
import type { Recipe } from './core/types';

interface Props {
  initial: Draft | null; // from the "Save recipe" bookmark
  existing: Recipe[];
  importUrl?: (url: string) => Promise<Draft>;
  onSave: (recipe: Recipe) => Promise<void>;
  onClose: () => void;
}

/** Import from a link or type it in; either way the person reviews the text before it is saved. */
export function AddRecipe({ initial, existing, importUrl, onSave, onClose }: Props) {
  const [d, setD] = useState<Draft>(initial ?? EMPTY_DRAFT);
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const twin = d.sourceUrl && existing.find((r) => r.sourceUrl === d.sourceUrl);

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
    run(() => onSave(recipeFromDraft(d)));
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
        <h3>Add a recipe</h3>
        {importUrl && <>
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
          {field('servings', 'Servings', { type: 'number', min: 1, step: 'any' })}
          {field('totalMinutes', 'Total minutes', { type: 'number', min: 1, step: 'any' })}
          {field('tags', 'Tags, separated by commas')}
          {field('sourceUrl', 'Source link', { type: 'url' })}
          {area('notes', 'Notes', 3)}
          {twin && <p className="msg">You already have “{twin.title}” from this link.</p>}
          {msg && <p className="msg">{msg}</p>}
          <div className="actions">
            <button className="primary grow" disabled={busy || !d.title.trim()}>Save recipe</button>
            <button type="button" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </aside>
  );
}
