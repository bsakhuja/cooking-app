import { useState } from 'react';
import { conflicts, type Guest } from './core/guests';
import { likedBy, likeNote, type Liker } from './core/likes';
import { isDinner, type DraftSlot } from './core/planner';
import { describeQuery, search } from './core/search';
import { recipeStatus, stars } from './core/status';
import { SearchInput } from './SearchInput';
import { today, type Store } from './store';
import { Thumb } from './ui';

const SHOWN = 40; // a large library is searched, not scrolled
const STATUS = { cooked: 'Cooked', planned: 'Planned', 'not-cooked': 'Not cooked' };

/** Choose what to cook on a day. */
export function DinnerPicker({ title, st, guests, avoid, onDay, planned, likers, suggestion, onPick, onClose }: {
  title: string;
  st: Store;
  guests: Guest[]; // coming that night
  avoid: string[]; // the household's words and theirs
  onDay: Set<string>;
  planned: Map<string, string>; // recipe id to the day it is already on this week
  likers: Liker[]; // eating that night
  suggestion: () => DraftSlot | undefined;
  onPick: (recipeId: string, reason: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [none, setNone] = useState(false);
  const candidates = st.recipes.filter((r) => !onDay.has(r.id) && r.ingredients.length > 0);
  const found = search(candidates, q, { log: st.log, plan: st.plan, settings: st.settings, today: today() })
    // Dinners first, and title matches ahead of tag and ingredient matches.
    .map(({ recipe: r, rank }) => ({ r, rank: rank * 2 + (isDinner(r, { ...st.settings, avoid }) ? 0 : 1) }))
    .sort((a, b) => a.rank - b.rank || a.r.title.localeCompare(b.r.title));
  const understood = describeQuery(q);

  return (
    <aside className="sheet" onClick={onClose}>
      <div className="picker" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <button className="close" onClick={onClose}>Cancel</button>
        <h3>{title}</h3>
        <SearchInput autoFocus value={q} onChange={setQ} />
        {understood.length > 0 && <p className="dim understood" role="status">Showing: {understood.join(' · ')}</p>}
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
                  {likedBy(r, likers, st.settings).length > 0 && <small className="likes">♥ {likeNote(likedBy(r, likers, st.settings))}</small>}
                  {conflicts(r, guests).map((c) => <small key={c} className="conflict">⚠ {c}</small>)}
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
