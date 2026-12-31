interface Props {
  value: string; // comma separated, as in Draft.tags
  typed: string; // still in the box; the form includes it when saving
  known: string[]; // tags already in the library, offered as you type
  onChange: (value: string) => void;
  onTyped: (typed: string) => void;
}

const split = (s: string) => s.split(',').map((t) => t.trim()).filter(Boolean);

/** Reuses the library's spelling, so "Chicken" and "chicken" do not become two tags. */
export function addTags(value: string, typed: string, known: string[]): string {
  const tags = split(value);
  const next = [...tags];
  for (const t of split(typed)) {
    const same = (x: string) => x.toLowerCase() === t.toLowerCase();
    if (!next.some(same)) next.push(known.find(same) ?? t);
  }
  return next.length > tags.length ? next.join(', ') : value;
}

export function TagField({ value, typed, known, onChange, onTyped }: Props) {
  const tags = split(value);
  const add = () => { onChange(addTags(value, typed, known)); onTyped(''); };
  const others = known.filter((k) => !tags.some((t) => t.toLowerCase() === k.toLowerCase()));
  return (
    <div className="tagfield">
      <label htmlFor="tag-input">Tags</label>
      {tags.length > 0 && <ul className="pills">
        {tags.map((t, n) => (
          <li key={t}><span>{t}</span><button type="button" aria-label={`Remove tag ${t}`} onClick={() => onChange(tags.filter((_, i) => i !== n).join(', '))}>×</button></li>
        ))}
      </ul>}
      <div className="actions">
        <input
          id="tag-input" list="known-tags" value={typed} placeholder="Add tags, separated by commas"
          onChange={(e) => onTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <button type="button" onClick={add}>Add</button>
      </div>
      {others.length > 0 && <details className="tag-choices">
        <summary>Choose from your tags</summary>
        <div className="chips">
          {others.map((t) => <button type="button" key={t} onClick={() => onChange([...tags, t].join(', '))}>+ {t}</button>)}
        </div>
      </details>}
      <datalist id="known-tags">{known.map((t) => <option key={t} value={t} />)}</datalist>
    </div>
  );
}
