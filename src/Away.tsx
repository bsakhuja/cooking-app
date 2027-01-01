import { useState } from 'react';
import { addAway, pickDay, roster, withEaters, type Away } from './core/eaters';
import { addDays, weekStart } from './core/planner';
import { today, type Store } from './store';

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });
const short = (date: string) => format(date, { month: 'short', day: 'numeric' });
export const tripLabel = (a: Away) => (a.from === a.to ? short(a.from) : `${short(a.from)} to ${short(a.to)}`);
const addMonths = (month: string, n: number) => {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

/** One month; the first tap is the first day away and the second the last. */
function Calendar({ picked, onPick }: { picked?: Away; onPick: (day: string) => void }) {
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7));
  const first = weekStart(`${month}-01`);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i)).filter((d) => weekStart(d).slice(0, 7) <= month);
  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" aria-label="Previous month" disabled={month <= now.slice(0, 7)} onClick={() => setMonth(addMonths(month, -1))}>‹</button>
        <b>{format(`${month}-01`, { month: 'long', year: 'numeric' })}</b>
        <button type="button" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>›</button>
      </div>
      <div className="cal-grid">
        {days.slice(0, 7).map((d) => <small key={d} aria-hidden="true">{format(d, { weekday: 'narrow' })}</small>)}
        {days.map((d) => (d.slice(0, 7) !== month ? <span key={d} /> : (
          <button key={d} type="button" disabled={d < now} aria-label={format(d, { weekday: 'long', month: 'long', day: 'numeric' })}
            aria-pressed={!!picked && picked.from <= d && d <= picked.to} className={d === now ? 'today' : ''} onClick={() => onPick(d)}>
            {Number(d.slice(8))}
          </button>
        )))}
      </div>
    </div>
  );
}

/** Who is away and when: pick the people, tap the days, save. Trips already set are listed underneath. */
export function AwayPlanner({ st }: { st: Store }) {
  const eaters = roster(st.settings);
  const [who, setWho] = useState<string[]>(() => (eaters.length === 1 ? [eaters[0].id] : []));
  const [picked, setPicked] = useState<Away>();
  const [said, setSaid] = useState('');
  const now = today();
  const everyone = eaters.length > 0 && eaters.every((e) => who.includes(e.id));
  const trips = eaters.flatMap((e) => (e.away ?? []).filter((a) => a.to >= now).map((a) => ({ e, a })))
    .sort((x, y) => x.a.from.localeCompare(y.a.from) || x.e.name.localeCompare(y.e.name));

  const mark = () => {
    if (!picked) return;
    // Trips that ended over two weeks ago are dropped; recent ones still matter to history.
    st.saveSettings(withEaters(st.settings, addAway(eaters, who, picked, addDays(now, -14))));
    setSaid(`${eaters.filter((e) => who.includes(e.id)).map((e) => e.name).join(', ')} away ${tripLabel(picked)}.`);
    setPicked(undefined);
  };

  return (
    <div className="away">
      <div className="who" role="group" aria-label="Who is away">
        {eaters.map((e) => (
          <button key={e.id} type="button" className="choose" aria-pressed={who.includes(e.id)}
            onClick={() => setWho(who.includes(e.id) ? who.filter((x) => x !== e.id) : [...who, e.id])}>{e.name}</button>
        ))}
        {eaters.length > 1 && <button type="button" className="choose" aria-pressed={everyone}
          onClick={() => setWho(everyone ? [] : eaters.map((e) => e.id))}>Everyone</button>}
      </div>
      <small>Tap the first day away, then the last.</small>
      <Calendar picked={picked} onPick={(day) => { setPicked(pickDay(picked, day)); setSaid(''); }} />
      <button type="button" className="primary" disabled={!picked || !who.length} onClick={mark}>
        {!who.length ? 'Choose who is away' : picked ? `Mark away ${tripLabel(picked)}` : 'Choose the days'}
      </button>
      {said && <p className="dim" role="status">{said}</p>}
      {trips.length > 0 && <ul className="trips">
        {trips.map(({ e, a }) => (
          <li key={`${e.id}|${a.from}|${a.to}`}>
            <span><b>{e.name}</b> · {tripLabel(a)}</span>
            <button type="button" aria-label={`Remove ${e.name} away ${tripLabel(a)}`}
              onClick={() => st.saveSettings(withEaters(st.settings, eaters.map((x) =>
                (x.id === e.id ? { ...x, away: x.away!.filter((t) => t.from !== a.from || t.to !== a.to) } : x))))}>Remove</button>
          </li>
        ))}
      </ul>}
    </div>
  );
}

export function AwaySheet({ st, onClose }: { st: Store; onClose: () => void }) {
  return (
    <aside className="sheet" onClick={onClose}>
      <div className="picker" role="dialog" aria-label="Away dates" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <button className="close" autoFocus onClick={onClose}>Done</button>
        <h3>Who’s away?</h3>
        <AwayPlanner st={st} />
      </div>
    </aside>
  );
}
