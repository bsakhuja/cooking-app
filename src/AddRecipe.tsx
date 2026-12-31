import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { draftFromRecipe, editRecipe, EMPTY_DRAFT, insertSection, recipeFromDraft, samePage, type Draft } from './core/draft';
import { bookmarklet } from './core/recipe-page';
import { RECIPE_FILES } from './core/recipe-file';
import { addTags, TagField } from './Tags';
import type { Recipe } from './core/types';

interface Props {
  initial: Draft | null; // from the "Save recipe" bookmark, or a re-import
  editing?: Recipe; // change this recipe instead of adding one
  onUpdate?: (recipe: Recipe, page: Draft) => void; // the link is already saved: refresh that recipe instead
  existing: Recipe[];
  importUrl?: (url: string) => Promise<Draft>;
  onSave: (recipe: Recipe) => Promise<void>;
  onFiles?: (files: File[]) => void; // recipes exported from another app; saved without review
  onClose: () => void;
}

/** Add a recipe (from a link, a file or typed in) or edit one. Text from a link is always reviewed before it is saved. */
export function AddRecipe({ initial, editing, onUpdate, existing, importUrl, onSave, onClose, onFiles }: Props) {
  const [d, setD] = useState<Draft>(() => initial ?? (editing ? draftFromRecipe(editing) : EMPTY_DRAFT));
  const [typedTag, setTypedTag] = useState('');
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const knownTags = [...new Set(existing.flatMap((r) => r.tags))].sort();
  const twin = d.sourceUrl && existing.find((r) => r.id !== editing?.id && !!r.sourceUrl && samePage(r.sourceUrl, d.sourceUrl));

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

  const boxes = useRef<Partial<Record<keyof Draft, HTMLTextAreaElement | null>>>({});
  const addSection = (name: 'ingredients' | 'steps') => {
    const box = boxes.current[name]!;
    const next = insertSection(d[name], box.selectionStart);
    flushSync(() => setD({ ...d, [name]: next.text }));
    box.focus();
    box.setSelectionRange(next.start, next.end);
  };
  const sectioned = (name: 'ingredients' | 'steps', label: string) => (
    <div className="sectioned">
      <label>{label}<textarea ref={(el) => { boxes.current[name] = el; }} rows={8} value={d[name]} onChange={(e) => setD({ ...d, [name]: e.target.value })} /></label>
      <button type="button" onClick={() => addSection(name)}>+ Add section</button>
    </div>
  );

  return (
    <aside className="sheet">
      <div className="settings">
        <h3>{!editing ? 'Add a recipe' : initial ? 'Re-import recipe' : 'Edit recipe'}</h3>
        {editing && initial && <p>Ingredients, steps, servings and time now match the source page. Check them, then save. Your title, tags, notes, rating and photos are kept.</p>}
        {importUrl && !editing && <>
          <form className="actions" onSubmit={fetchLink}>
            <input type="url" required placeholder="Paste a recipe link" value={link} onChange={(e) => setLink(e.target.value)} />
            <button disabled={busy}>Import</button>
          </form>
          <details>
            <summary>A site that refuses the link</summary>
            <p>Make a bookmark in your browser and paste this as its address. Then, on a recipe page where you are signed in, open the bookmark. The recipe opens here to review.</p>
            <button type="button" onClick={() => navigator.clipboard.writeText(bookmarklet(location.origin)).then(() => setMsg('Copied.'))}>Copy “Save recipe” bookmark</button>
          </details>
        </>}
        {onFiles && !editing && !initial && <>
          <label className="btn">Import from a file<input type="file" multiple accept={RECIPE_FILES} hidden onChange={(e) => onFiles([...(e.target.files ?? [])])} /></label>
          <small>For recipes exported from another app: Crouton, Paprika or Mela, or schema.org recipe JSON. You can choose many at once, and they are saved straight to your library.</small>
          <small>Or type one in:</small>
        </>}
        <form className="settings" onSubmit={save}>
          {field('title', 'Title', { required: true })}
          {sectioned('ingredients', 'Ingredients, one per line')}
          {sectioned('steps', 'Steps, one per line')}
          <small>A line starting with ## is a section heading, such as “## Batter”. Use the same name for ingredients and steps, and cook mode shows the right ones together.</small>
          {field('servings', 'Servings', { type: 'number', min: 0, step: 'any' })}
          {field('totalMinutes', 'Total minutes', { type: 'number', min: 0, step: 'any' })}
          <TagField value={d.tags} typed={typedTag} known={knownTags} onTyped={setTypedTag} onChange={(tags) => setD((p) => ({ ...p, tags }))} />
          <small>Protein, cuisine, season and course are also tagged automatically. A tag you add replaces the automatic one of that kind.</small>
          {field('sourceUrl', 'Source link', { type: editing?.sourceUrl && !/^https?:\/\/\S+$/i.test(editing.sourceUrl) ? 'text' : 'url' })}
          {area('notes', 'Notes', 3)}
          {twin && <p className="msg">You already have “{twin.title}” from this link. {onUpdate && <button type="button" className="link" onClick={() => onUpdate(twin, d)}>Update that recipe instead</button>}</p>}
          {msg && <p className="msg">{msg}</p>}
          <div className="actions">
            <button className="primary grow" disabled={busy || !d.title.trim()}>{editing ? 'Save changes' : twin ? 'Save as new recipe' : 'Save recipe'}</button>
            <button type="button" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </aside>
  );
}
