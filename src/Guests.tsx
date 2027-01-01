import { useState, type FormEvent } from 'react';
import { fullHome, homeOn } from './core/eaters';
import { words } from './core/words';
import { guestNight, guestsAt, withGuests, type Guest, type GuestNight } from './core/guests';
import { EMPTY_WEEK } from './core/planner';
import type { Store } from './store';

const CAUTION = 'Avoid words only match titles, tags and ingredients. Check recipes yourself for allergies.';

function AddGuest({ onAdd }: { onAdd: (g: Guest) => void }) {
  return (
    <form className="actions add-guest" onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      const name = String(f.get('name')).trim();
      if (!name) return;
      const likes = words(String(f.get('likes')));
      onAdd({ id: crypto.randomUUID(), name, avoid: words(String(f.get('avoid'))), ...(likes.length && { likes }) });
      form.reset();
    }}>
      <input name="name" aria-label="Guest name" placeholder="Name" maxLength={60} />
      <input name="avoid" aria-label="Foods they avoid, comma separated" placeholder="Avoids, comma separated" maxLength={200} />
      <input name="likes" aria-label="Foods they like, comma separated" placeholder="Likes, comma separated" maxLength={200} />
      <button>Add guest</button>
    </form>
  );
}

/** Who is coming on one night. Changes save as they are made. */
export function GuestSheet({ title, st, start, date, onClose }: { title: string; st: Store; start: string; date: string; onClose: () => void }) {
  const week = st.weeks[start] ?? EMPTY_WEEK;
  const night: GuestNight = guestNight(date, st.weeks) ?? { ids: [], others: 0 };
  const saved = st.settings.guests ?? [];
  const set = (next: GuestNight) => st.saveWeek(start, withGuests(week, date, next));
  // One number for everyone coming: ticking a saved guest is part of it, not on top of it.
  const named = guestsAt(night, st.settings).length;
  const home = homeOn(date, week, st.settings);
  const total = named + night.others;
  const setTotal = (n: number) => set({ ...night, others: Math.max(0, Math.min(50, Math.floor(n) || 0) - named) });
  return (
    <aside className="sheet" onClick={onClose}>
      <div className="picker" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <button className="close" autoFocus onClick={onClose}>Done</button>
        <h3>{title}</h3>
        <div className="others">
          <span>Guests</span>
          <button type="button" aria-label="One fewer" disabled={total <= named} onClick={() => setTotal(total - 1)}>−</button>
          <input type="number" inputMode="numeric" aria-label="Number of guests" min={named} max={50} value={total || ''} placeholder="0"
            onChange={(e) => setTotal(Number(e.target.value))} />
          <button type="button" aria-label="One more" disabled={total >= 50} onClick={() => setTotal(total + 1)}>+</button>
        </div>
        <p><b>Cooking for {home + total}</b>: {home}{home < fullHome(st.settings) && ` of ${fullHome(st.settings)}`} at home{total > 0 && ` + ${total} ${total === 1 ? 'guest' : 'guests'}`}</p>
        {saved.map((g) => (
          <label key={g.id} className="guest">
            <input type="checkbox" checked={night.ids.includes(g.id)}
              onChange={(e) => set(e.target.checked
                ? { ids: [...night.ids, g.id], others: Math.max(0, night.others - 1) }
                : { ...night, ids: night.ids.filter((id) => id !== g.id) })} />
            <span><b>{g.name}</b>{g.avoid.length > 0 && <small>Avoids {g.avoid.join(', ')}</small>}{!!g.likes?.length && <small>Likes {g.likes.join(', ')}</small>}</span>
          </label>
        ))}
        {saved.length > 0 && <p><small>Ticked guests are included in the number above.</small></p>}
        <details>
          <summary>Save a guest and what they like or avoid (optional)</summary>
          <AddGuest onAdd={(g) => {
            st.saveSettings({ ...st.settings, guests: [...saved, g] });
            set({ ids: [...night.ids, g.id], others: Math.max(0, night.others - 1) });
          }} />
        </details>
        <p><small>{CAUTION}</small></p>
      </div>
    </aside>
  );
}

/** Saved guest profiles, in Settings. */
export function GuestList({ st }: { st: Store }) {
  const saved = st.settings.guests ?? [];
  const [status, setStatus] = useState('');
  const save = (guests: Guest[], said: string) => { st.saveSettings({ ...st.settings, guests }); setStatus(said); };
  return (
    <section className="settings">
      <h2>Guests</h2>
      {saved.map((g) => (
        <div key={g.id} className="eater">
          <b>{g.name}</b>
          {(['avoid', 'likes'] as const).map((field) => (
            <label key={field}>{field === 'avoid' ? 'Avoids' : 'Likes'}
              <input defaultValue={g[field]?.join(', ')} placeholder="Nothing noted" maxLength={200} aria-label={`${g.name} ${field}`}
                onBlur={(e) => {
                  const next = words(e.target.value);
                  if (next.join() !== (g[field] ?? []).join()) save(saved.map((x) => (x.id === g.id ? { ...x, [field]: next } : x)), `Saved ${g.name}`);
                }} />
            </label>
          ))}
          <button type="button" aria-label={`Remove ${g.name}`} onClick={() => save(saved.filter((x) => x.id !== g.id), `Removed ${g.name}`)}>Remove</button>
        </div>
      ))}
      <AddGuest onAdd={(g) => save([...saved, g], `Added ${g.name}`)} />
      <small>{status || CAUTION}</small>
    </section>
  );
}
