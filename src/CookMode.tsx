import { useEffect, useRef, useState } from 'react';
import { createAlarm } from './alarm';
import { cookLines, cookSteps, findTimers, formatDuration } from './core/cook';
import { ingredientMentions, ingredientsForStep, shortName, type Mention, type StepIngredient } from './core/step-ingredients';
import { byWeight, convertText, displayQuantity, usesUsUnits, type Units } from './core/units';
import { UnitSelect } from './UnitSelect';
import type { Ingredient, Recipe } from './core/types';

export const WeightNote = () => <p><small>≈ weights are estimates from King Arthur Baking’s weight chart. Amounts without one are left as written.</small></p>;

export function IngredientList({ items, factor = 1, units }: { items: Ingredient[]; factor?: number; units: Units }) {
  return (
    <ul className="ingredients">
      {items.map((i, n) => i.section
        ? <li key={n} className="section">{i.name}</li>
        : <li key={n}><b>{displayQuantity(i.quantity, i.name, factor, units)}</b> <span>{i.quantity ? i.name : convertText(i.name, units)}</span></li>)}
    </ul>
  );
}

/** A stretch of a step with the ingredients it names as buttons. */
function StepText({ text, from, to, mentions, onTap }: { text: string; from: number; to: number; mentions: Mention[]; onTap: (m: StepIngredient[]) => void }) {
  const parts = [];
  let at = from;
  for (const m of mentions.filter((m) => m.start >= from && m.start < to)) {
    parts.push(text.slice(at, m.start));
    parts.push(<button key={m.start} type="button" className="ing" onClick={(e) => { e.stopPropagation(); onTap(m.ingredients); }}>{text.slice(m.start, m.end)}</button>);
    at = m.end;
  }
  parts.push(text.slice(at, to));
  return <>{parts}</>;
}

/** A panel up from the bottom, closed by Done, Escape or a tap outside it. */
function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      <div>
        {children}
        <button type="button" onClick={() => ref.current?.close()}>Done</button>
      </div>
    </dialog>
  );
}

interface Running { id: number; label: string; endsAt: number }

interface CookProps { recipe: Recipe; scale?: number; units: Units; onUnits: (u: Units) => void; onClose: () => void; onDone: () => void }

export function CookMode({ recipe, scale = 1, units, onUnits, onClose, onDone }: CookProps) {
  const [step, setStep] = useState(0);
  const [factor, setFactor] = useState(scale);
  const [timers, setTimers] = useState<Running[]>([]);
  const [now, setNow] = useState(Date.now());
  const [custom, setCustom] = useState<{ min: string; sec: string }>();
  // One tickable line per sentence, or the step as one paragraph. Remembered on this device.
  const [checklist, setChecklist] = useState(() => localStorage.getItem('cookChecklist') !== 'off');
  // Lines ticked off, as "step.line"; starts clear each time cook mode is opened.
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [tapped, setTapped] = useState<StepIngredient[]>();
  const [showAll, setShowAll] = useState(false);
  const [fullTitle, setFullTitle] = useState(false);
  const swipe = useRef<{ x: number; y: number }>(undefined);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  // Keep the screen on while cooking. The lock drops when the tab is hidden, so re-request on return.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let closed = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (closed) await l?.release();
        else lock = l;
      } catch { /* unsupported or denied: cooking still works */ }
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);

  // One alarm per cook session. It rings while any finished timer has not been dismissed.
  const [alarm] = useState(() => createAlarm());
  const finished = timers.filter((t) => t.endsAt <= now).map((t) => t.id).join();
  useEffect(() => {
    if (!finished) return;
    alarm.start();
    return () => alarm.stop();
  }, [alarm, finished]);
  useEffect(() => () => alarm.close(), [alarm]);

  const [wide] = useState(() => window.matchMedia('(min-width: 860px)').matches);
  const steps = cookSteps(recipe.steps);
  const total = steps.length;
  const written = steps[step]?.text ?? 'This recipe has no steps.';
  const usRecipe = usesUsUnits([...recipe.ingredients.map((i) => i.quantity), ...recipe.steps]);
  const text = convertText(written, units, usRecipe);
  const needed = ingredientsForStep(written, recipe.ingredients, steps[step]?.section);

  const mentions = ingredientMentions(text, recipe.ingredients, steps[step]?.section);
  const found = findTimers(written);
  const short = needed.map((m) => shortName(m.ingredient.name));
  const toggle = (id: string) => setDone((all) => { const next = new Set(all); if (!next.delete(id)) next.add(id); return next; });
  const go = (to: number) => { setStep(Math.min(Math.max(to, 0), Math.max(total - 1, 0))); setCustom(undefined); };
  function openCustom() {
    const seconds = found[0]?.seconds ?? 300;
    setCustom({ min: String(Math.floor(seconds / 60)), sec: String(seconds % 60) });
  }
  const amount = (i: Ingredient) => displayQuantity(i.quantity, i.name, factor, units);
  const rows = (list: StepIngredient[]) => (
    <ul className="ingredients">
      {list.map(({ ingredient: i, section }, n) => (
        <li key={n}>
          <b>{amount(i)}</b>
          <span>{i.quantity ? i.name : convertText(i.name, units)}{section && <small> · {section}</small>}</span>
        </li>
      ))}
    </ul>
  );

  function startTimer(label: string, seconds: number) {
    alarm.unlock();
    const start = Date.now();
    setNow(start); // otherwise the first tick shows one second too many
    setTimers((all) => [...all, { id: Math.max(start, ...all.map((t) => t.id + 1)), label, endsAt: start + seconds * 1000 }]);
  }
  // A finished timer counts from now; a running one is never cut below ten seconds.
  function adjust(id: number, seconds: number) {
    const at = Date.now();
    setNow(at);
    setTimers((all) => all.map((t) => (t.id === id ? { ...t, endsAt: Math.max(at + 10_000, Math.max(t.endsAt, at) + seconds * 1000) } : t)));
  }
  const customSeconds = custom ? Math.round(Number(custom.min || 0) * 60 + Number(custom.sec || 0)) : 0;

  return (
    // Any tap re-enables sound if the phone suspended it while the app was hidden.
    <div className="cook" onPointerDown={alarm.unlock}>
      <div className="bar">
        <button onClick={onClose}>Close</button>
        <details className="options">
          <summary>Options</summary>
          <div>
            <label>Scale
              <select value={factor} onChange={(e) => setFactor(Number(e.target.value))}>
                {[...new Set([0.5, 1, 1.5, 2, 3, scale])].sort((a, b) => a - b).map((f) => <option key={f} value={f}>{Math.round(f * 100) / 100}×</option>)}
              </select>
            </label>
            <label>Units <UnitSelect units={units} onChange={onUnits} /></label>
            <button type="button" onClick={(e) => { openCustom(); e.currentTarget.closest('details')!.open = false; }}>Custom timer</button>
          </div>
        </details>
      </div>
      <button className={fullTitle ? 'title full' : 'title'} onClick={() => setFullTitle(!fullTitle)}>{recipe.title}</button>
      <div className="progress" aria-hidden="true"><span style={{ width: `${total ? ((step + 1) / total) * 100 : 0}%` }} /></div>
      <div className="body">
        {/* Swipe left for the next step and right to go back. */}
        <div
          className="panel"
          onTouchStart={(e) => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const from = swipe.current;
            if (!from) return;
            const dx = e.changedTouches[0].clientX - from.x;
            if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(e.changedTouches[0].clientY - from.y)) go(step + (dx < 0 ? 1 : -1));
          }}
        >
          <div className="step-head">
            <p className="count">{steps[step]?.section && <>{steps[step].section} · </>}Step {total ? step + 1 : 0} of {total}</p>
            <button
              type="button" className="mode" aria-pressed={checklist}
              onClick={() => { localStorage.setItem('cookChecklist', checklist ? 'off' : 'on'); setChecklist(!checklist); }}
            >Checklist</button>
          </div>
          {checklist ? (
            <>
              {needed.length > 0 && (
                <ul className="chips" aria-label="For this step">
                  {needed.map(({ ingredient: i, section }, n) => (
                    <li key={n}>
                      {amount(i) && <><b>{amount(i)}</b> </>}
                      {i.quantity ? short[n] : convertText(short[n], units)}
                      {/* Two of the same name are told apart by their headings. */}
                      {section && short.filter((s) => s === short[n]).length > 1 && ` (${section})`}
                    </li>
                  ))}
                </ul>
              )}
              <ul className="lines">
                {cookLines(text).map((l, n) => {
                  const id = `${step}.${n}`;
                  return (
                    <li key={id} className={done.has(id) ? 'ticked' : ''} onClick={() => toggle(id)}>
                      <button type="button" className="tick" aria-pressed={done.has(id)} aria-label={`Line ${n + 1} done`} onClick={(e) => { e.stopPropagation(); toggle(id); }} />
                      <span><StepText text={text} from={l.start} to={l.end} mentions={mentions} onTap={setTapped} /></span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <>
              <p className="step"><StepText text={text} from={0} to={text.length} mentions={mentions} onTap={setTapped} /></p>
              {needed.length > 0 && (
                <div className="needed">
                  <h4>For this step</h4>
                  {rows(needed)}
                </div>
              )}
            </>
          )}
          {byWeight(units) && needed.length > 0 && <WeightNote />}
          {(found.length > 0 || custom || timers.length > 0) && (
            <div className="starts">
              {found.map((t, n) => (
                <button key={n} onClick={() => startTimer(t.label, t.seconds)}>Start {t.label} timer</button>
              ))}
              {found.length > 0 && <button className="other" aria-expanded={!!custom} onClick={() => (custom ? setCustom(undefined) : openCustom())}>Custom timer</button>}
            </div>
          )}
          {custom && (
            <form className="custom-timer" onSubmit={(e) => {
              e.preventDefault();
              if (customSeconds <= 0) return;
              startTimer(`Step ${step + 1} · ${formatDuration(customSeconds)}`, customSeconds);
              setCustom(undefined);
            }}>
              <label><input type="number" inputMode="numeric" min={0} max={1440} value={custom.min} onChange={(e) => setCustom({ ...custom, min: e.target.value })} /> min</label>
              <label><input type="number" inputMode="numeric" min={0} max={59} value={custom.sec} onChange={(e) => setCustom({ ...custom, sec: e.target.value })} /> sec</label>
              <button disabled={customSeconds <= 0}>Start</button>
            </form>
          )}
          {timers.length > 0 && <p><small>Keep this screen open. Timers can't ring if the phone is locked or you switch apps.</small></p>}
          <ul className="timers">
            {timers.map((t) => {
              const left = Math.max(0, Math.ceil((t.endsAt - now) / 1000));
              return (
                <li key={t.id} className={left ? '' : 'done'}>
                  <b>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Done'}</b>
                  <span>{t.label}</span>
                  {left > 0 && <button aria-label={`Take a minute off ${t.label}`} onClick={() => adjust(t.id, -60)}>−1 min</button>}
                  <button aria-label={`Add a minute to ${t.label}`} onClick={() => adjust(t.id, 60)}>+1 min</button>
                  <button onClick={() => setTimers((all) => all.filter((x) => x.id !== t.id))}>Dismiss</button>
                </li>
              );
            })}
          </ul>
        </div>
        {wide && (
          <aside>
            <h4>All ingredients</h4>
            <IngredientList items={recipe.ingredients} factor={factor} units={units} />
            {byWeight(units) && <WeightNote />}
          </aside>
        )}
      </div>
      <div className="nav">
        <button disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
        {!wide && <button className="all" aria-label="All ingredients" onClick={() => setShowAll(true)}>☰</button>}
        {step >= total - 1
          ? <button className="next" onClick={onDone}>Done cooking</button>
          : <button className="next" onClick={() => go(step + 1)}>Next</button>}
      </div>
      {tapped && <Sheet label="Ingredient amount" onClose={() => setTapped(undefined)}>{rows(tapped)}</Sheet>}
      {showAll && (
        <Sheet label="All ingredients" onClose={() => setShowAll(false)}>
          <h4>All ingredients</h4>
          <IngredientList items={recipe.ingredients} factor={factor} units={units} />
          {byWeight(units) && <WeightNote />}
        </Sheet>
      )}
    </div>
  );
}
