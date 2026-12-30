import { useEffect, useState } from 'react';
import { createAlarm } from './alarm';
import { cookSteps, findTimers, scaleQuantity } from './core/cook';
import type { Ingredient, Recipe } from './core/types';

export function IngredientList({ items, factor = 1 }: { items: Ingredient[]; factor?: number }) {
  return (
    <ul className="ingredients">
      {items.map((i, n) => i.section
        ? <li key={n} className="section">{i.name}</li>
        : <li key={n}><b>{scaleQuantity(i.quantity, factor)}</b> <span>{i.name}</span></li>)}
    </ul>
  );
}

interface Running { id: number; label: string; endsAt: number }

export function CookMode({ recipe, onClose, onDone }: { recipe: Recipe; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [factor, setFactor] = useState(1);
  const [timers, setTimers] = useState<Running[]>([]);
  const [now, setNow] = useState(Date.now());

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
  const text = steps[step]?.text ?? 'This recipe has no steps.';

  return (
    // Any tap re-enables sound if the phone suspended it while the app was hidden.
    <div className="cook" onPointerDown={alarm.unlock}>
      <div className="bar">
        <button onClick={onClose}>Close</button>
        <b>{recipe.title}</b>
        <select value={factor} onChange={(e) => setFactor(Number(e.target.value))} aria-label="Scale">
          {[0.5, 1, 1.5, 2, 3].map((f) => <option key={f} value={f}>{f}×</option>)}
        </select>
      </div>
      <div className="progress" aria-hidden="true"><span style={{ width: `${total ? ((step + 1) / total) * 100 : 0}%` }} /></div>
      <div className="body">
        <div className="panel">
          <p className="count">{steps[step]?.section && <>{steps[step].section} · </>}Step {total ? step + 1 : 0} of {total}</p>
          <p className="step">{text}</p>
          <div className="starts">
            {findTimers(text).map((t, n) => (
              <button key={n} onClick={() => {
                alarm.unlock();
                const start = Date.now();
                setNow(start); // otherwise the first tick shows one second too many
                setTimers((all) => [...all, { id: start + n, label: t.label, endsAt: start + t.seconds * 1000 }]);
              }}>
                Start {t.label} timer
              </button>
            ))}
          </div>
          {timers.length > 0 && <p><small>Keep this screen open. Timers can't ring if the phone is locked or you switch apps.</small></p>}
          <ul className="timers">
            {timers.map((t) => {
              const left = Math.max(0, Math.ceil((t.endsAt - now) / 1000));
              return (
                <li key={t.id} className={left ? '' : 'done'}>
                  <b>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Done'}</b>
                  <span>{t.label}</span>
                  <button onClick={() => setTimers((all) => all.filter((x) => x.id !== t.id))}>Dismiss</button>
                </li>
              );
            })}
          </ul>
        </div>
        <details open={wide}>
          <summary>Ingredients ({recipe.ingredients.length})</summary>
          <IngredientList items={recipe.ingredients} factor={factor} />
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
