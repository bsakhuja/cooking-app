import { useEffect, useState } from 'react';
import { createAlarm } from './alarm';
import { cookSteps, findTimers, formatDuration } from './core/cook';
import { ingredientsForStep } from './core/step-ingredients';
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

interface Running { id: number; label: string; endsAt: number }

interface CookProps { recipe: Recipe; scale?: number; units: Units; onUnits: (u: Units) => void; onClose: () => void; onDone: () => void }

export function CookMode({ recipe, scale = 1, units, onUnits, onClose, onDone }: CookProps) {
  const [step, setStep] = useState(0);
  const [factor, setFactor] = useState(scale);
  const [timers, setTimers] = useState<Running[]>([]);
  const [now, setNow] = useState(Date.now());
  const [custom, setCustom] = useState<{ min: string; sec: string }>();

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
        <b>{recipe.title}</b>
        <select value={factor} onChange={(e) => setFactor(Number(e.target.value))} aria-label="Scale">
          {[...new Set([0.5, 1, 1.5, 2, 3, scale])].sort((a, b) => a - b).map((f) => <option key={f} value={f}>{Math.round(f * 100) / 100}×</option>)}
        </select>
      </div>
      <div className="progress" aria-hidden="true"><span style={{ width: `${total ? ((step + 1) / total) * 100 : 0}%` }} /></div>
      <div className="body">
        <div className="panel">
          <div className="step-head">
            <p className="count">{steps[step]?.section && <>{steps[step].section} · </>}Step {total ? step + 1 : 0} of {total}</p>
            <UnitSelect units={units} onChange={onUnits} />
          </div>
          <p className="step">{text}</p>
          {needed.length > 0 && (
            <div className="needed">
              <h4>For this step</h4>
              <ul className="ingredients">
                {needed.map(({ ingredient: i, section }, n) => (
                  <li key={n}>
                    <b>{displayQuantity(i.quantity, i.name, factor, units)}</b>
                    <span>{i.quantity ? i.name : convertText(i.name, units)}{section && <small> · {section}</small>}</span>
                  </li>
                ))}
              </ul>
              {byWeight(units) && <WeightNote />}
            </div>
          )}
          <div className="starts">
            {findTimers(written).map((t, n) => (
              <button key={n} onClick={() => startTimer(t.label, t.seconds)}>Start {t.label} timer</button>
            ))}
            <button
              className="other" aria-expanded={!!custom}
              onClick={() => { const found = findTimers(written)[0]?.seconds ?? 300; setCustom(custom ? undefined : { min: String(Math.floor(found / 60)), sec: String(found % 60) }); }}
            >Custom timer</button>
          </div>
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
        <details open={wide}>
          <summary>All ingredients ({recipe.ingredients.length})</summary>
          <IngredientList items={recipe.ingredients} factor={factor} units={units} />
          {byWeight(units) && <WeightNote />}
        </details>
      </div>
      <div className="nav">
        <button disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        {step >= total - 1
          ? <button className="next" onClick={onDone}>Done cooking</button>
          : <button className="next" onClick={() => setStep(step + 1)}>Next</button>}
      </div>
    </div>
  );
}
