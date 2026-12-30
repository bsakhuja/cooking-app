import { useState } from 'react';
import { isDinner, type DraftSlot } from './core/planner';
import { recipeStatus, stars } from './core/status';
import type { Store } from './store';
import { Thumb } from './ui';

const SHOWN = 40; // a large library is searched, not scrolled
const STATUS = { cooked: 'Cooked', planned: 'Planned', 'not-cooked': 'Not cooked' };

/** Choose what to cook on a day. */
export function DinnerPicker({ title, st, onDay, planned, suggestion, onPick, onClose }: {
  title: string;
  st: Store;
  onDay: Set<string>;
  planned: Map<string, string>; // recipe id to the day it is already on this week
  suggestion: () => DraftSlot | undefined;
  onPick: (recipeId: string, reason: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [none, setNone] = useState(false);
  const query = q.trim().toLowerCase();
  const found = st.recipes
    .filter((r) => !onDay.has(r.id) && r.ingredients.length > 0 &&
      (!query || r.title.toLowerCase().includes(query) || r.ingredients.some((i) => i.name.toLowerCase().includes(query))))
    // Dinners first, and title matches ahead of ingredient matches.
    .map((r) => ({ r, rank: (r.title.toLowerCase().includes(query) ? 0 : 2) + (isDinner(r, st.settings) ? 0 : 1) }))
    .sort((a, b) => a.rank - b.rank || a.r.title.localeCompare(b.r.title));

  return (
    <aside className="sheet" onClick={onClose}>
      <div className="picker" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <button className="close" onClick={onClose}>Cancel</button>
        <h3>{title}</h3>
        <input className="search" type="search" autoFocus aria-label="Search recipes" placeholder="Title or ingredient" value={q} onChange={(e) => setQ(e.target.value)} />
        <button onClick={() => { const s = suggestion(); if (s) onPick(s.recipeId, s.reason); else setNone(true); }}>Pick one for me</button>
        {none && <p className="msg">Nothing else fits the planner's rules. Choose one below.</p>}
        <ul>
          {found.slice(0, SHOWN).map(({ r }) => (
            <li key={r.id}>
              <button className="dish" onClick={() => onPick(r.id, 'Your pick')}>
                <Thumb store={st.photos} id={r.id} title={r.title} count={r.photoCount} />
                <span>
                  <b>{r.title}</b>
                  <small>{[STATUS[recipeStatus(r, st.log, st.plan)], stars(r, st.log) && `★ ${stars(r, st.log)}`, planned.has(r.id) && `on ${planned.get(r.id)}`].filter(Boolean).join(' · ')}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!found.length && <p className="dim">No recipes match.</p>}
        {found.length > SHOWN && <p className="dim">{found.length - SHOWN} more. Search to narrow the list.</p>}
      </div>
    </aside>
  );
}
