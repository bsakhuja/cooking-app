import { useState } from 'react';
import { STARTER_RECIPES } from './core/starter-recipes';
import type { Store } from './store';

/** Shown on Home to a household that has just been created, until it says it is done. */
export function GettingStarted({ st, onAdd, onSettings, onPlan }: {
  st: Store;
  onAdd: () => void;
  onSettings: () => void;
  onPlan: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const missing = STARTER_RECIPES.filter((s) => !st.recipes.some((r) => r.id === s.id)).length;

  async function addStarters() {
    setBusy(true);
    setMsg('');
    try { await st.addStarters(); } catch (e) { setMsg(`Not added, try again: ${(e as Error).message}`); }
    setBusy(false);
  }

  return (
    <div className="remind start">
      <h2>Getting started</h2>
      <h3>1. Add some recipes</h3>
      <p>Paste a link, type one in or import a file from another app. Or start with {STARTER_RECIPES.length} simple dinners, which you can edit or delete.</p>
      <div className="actions">
        <button className={st.recipes.length ? '' : 'primary'} onClick={onAdd}>Add my own</button>
        <button disabled={busy || !missing} onClick={addStarters}>{!missing ? 'Starters added' : busy ? 'Adding…' : 'Add starter recipes'}</button>
      </div>
      {msg && <p className="msg" role="status">{msg}</p>}
      <h3>2. Say who eats here</h3>
      <p>Add the people at your table, foods to avoid and how many nights you cook. You can invite another adult there too.</p>
      <div className="actions"><button onClick={onSettings}>Open Settings</button></div>
      <h3>3. Plan your week</h3>
      <p>{st.recipes.length ? 'Get a draft, change what you like and approve it. The grocery list follows.' : 'Add a few recipes first.'}</p>
      <div className="actions">
        <button className={st.recipes.length ? 'primary' : ''} disabled={!st.recipes.length} onClick={onPlan}>Plan my week</button>
        <button className="link" onClick={() => st.saveSettings({ ...st.settings, gettingStarted: false })}>Hide this</button>
      </div>
    </div>
  );
}
