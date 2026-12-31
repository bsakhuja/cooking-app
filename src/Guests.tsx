import { useState, type FormEvent } from 'react';
import { guestNight, withGuests, type Guest, type GuestNight } from './core/guests';
import { EMPTY_WEEK } from './core/planner';
import type { Store } from './store';

const words = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const CAUTION = 'Avoid words only match titles, tags and ingredients. Check recipes yourself for allergies.';

function AddGuest({ onAdd }: { onAdd: (g: Guest) => void }) {
  return (
    <form className="actions add-guest" onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      const name = String(f.get('name')).trim();
      if (!name) return;
      onAdd({ id: crypto.randomUUID(), name, avoid: words(String(f.get('avoid'))) });
      form.reset();
    }}>
      <input name="name" aria-label="Guest name" placeholder="Name" maxLength={60} />
      <input name="avoid" aria-label="Foods they avoid, comma separated" placeholder="Avoids, comma separated" maxLength={200} />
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
  return (
    <aside className="sheet" onClick={onClose}>
      <div className="picker" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <button className="close" autoFocus onClick={onClose}>Done</button>
        <h3>{title}</h3>
        {saved.map((g) => (
          <label key={g.id} className="guest">
            <input type="checkbox" checked={night.ids.includes(g.id)}
              onChange={(e) => set({ ...night, ids: e.target.checked ? [...night.ids, g.id] : night.ids.filter((id) => id !== g.id) })} />
            <span><b>{g.name}</b>{g.avoid.length > 0 && <small>Avoids {g.avoid.join(', ')}</small>}</span>
          </label>
        ))}
        <label className="others">Other people
          <input type="number" min={0} max={50} value={night.others || ''} placeholder="0"
            onChange={(e) => set({ ...night, others: Math.max(0, Math.min(50, Math.floor(Number(e.target.value)) || 0)) })} />
        </label>
        <p className="dim">Save someone to remember what they avoid:</p>
        <AddGuest onAdd={(g) => {
          st.saveSettings({ ...st.settings, guests: [...saved, g] });
          set({ ...night, ids: [...night.ids, g.id] });
        }} />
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
        <div key={g.id} className="actions">
          <label className="grow">{g.name} avoids
            <input defaultValue={g.avoid.join(', ')} placeholder="Nothing noted" maxLength={200}
              onBlur={(e) => {
                const avoid = words(e.target.value);
                if (avoid.join() !== g.avoid.join()) save(saved.map((x) => (x.id === g.id ? { ...x, avoid } : x)), `Saved ${g.name}`);
              }} />
          </label>
          <button type="button" aria-label={`Remove ${g.name}`} onClick={() => save(saved.filter((x) => x.id !== g.id), `Removed ${g.name}`)}>Remove</button>
        </div>
      ))}
      <AddGuest onAdd={(g) => save([...saved, g], `Added ${g.name}`)} />
      <small>{status || CAUTION}</small>
    </section>
  );
}
