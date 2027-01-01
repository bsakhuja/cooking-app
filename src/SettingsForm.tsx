import { useState } from 'react';
import { handledThrough } from './core/autolog';
import { DEFAULT_STAPLES } from './core/grocery';
import type { Settings } from './core/planner';
import { today } from './store';

const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export function SettingsForm({ settings, onSave }: { settings: Settings; onSave: (s: Settings) => void }) {
  const [saved, setSaved] = useState(false);
  const number = (name: keyof Settings, text: string, max: number) => (
    <label>{text}<input name={name} type="number" min={0} max={max} defaultValue={settings[name] as number} /></label>
  );
  return (
    <form className="settings" onChange={() => setSaved(false)} onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const autoLog = f.get('autoLog') === 'on';
      onSave({
        ...settings,
        autoLog,
        // Turning it back on starts from today rather than filling in the days it was off.
        autoLoggedThrough: autoLog && settings.autoLog === false ? handledThrough(settings, today()) : settings.autoLoggedThrough,
        nightsPerWeek: Number(f.get('nightsPerWeek')),
        newPerWeek: Number(f.get('newPerWeek')),
        excludeWeeks: Number(f.get('excludeWeeks')),
        proteins: list(String(f.get('proteins'))),
        avoid: list(String(f.get('avoid'))),
        location: String(f.get('location')).trim(),
        servings: Number(f.get('servings')) || undefined,
        people: settings.eaters?.length ? settings.people : Number(f.get('people')) || undefined,
        staples: list(String(f.get('staples'))),
      });
      setSaved(true);
    }}>
      <h2>Planning settings</h2>
      {number('nightsPerWeek', 'Cooking nights per week', 7)}
      {number('newPerWeek', 'New recipes per week', 7)}
      {number('excludeWeeks', 'Skip anything cooked in the last (weeks)', 52)}
      <label>Preferred proteins, comma separated<input name="proteins" defaultValue={settings.proteins.join(', ')} /></label>
      <label>Words to avoid, comma separated<input name="avoid" defaultValue={settings.avoid.join(', ')} /></label>
      <small>This only matches words in titles, tags and ingredients. Check recipes yourself for dietary needs.</small>
      <label>Location (for the AI planner later)<input name="location" defaultValue={settings.location} /></label>
      <h2>Cooking history</h2>
      <label className="check"><input name="autoLog" type="checkbox" defaultChecked={settings.autoLog !== false} />Mark planned dinners as cooked</label>
      <small>The day after a planned dinner, it is added to your history. Remove the entry if you didn’t make it, and it carries over again.</small>
      <h2>Grocery list</h2>
      {!settings.eaters?.length && <>
        <label>People eating at home<input name="people" type="number" min={1} max={50} placeholder="2" defaultValue={settings.people ?? ''} /></label>
        <small>Used with your guests to size dinners. List who eats here below to set portions and away dates.</small>
      </>}
      <label>Servings to cook per dinner (blank keeps each recipe as written)<input name="servings" type="number" min={1} max={50} defaultValue={settings.servings ?? ''} /></label>
      <label>Pantry staples to hide, comma separated<input key={String(settings.staples)} name="staples" defaultValue={(settings.staples ?? DEFAULT_STAPLES).join(', ')} /></label>
      <button className="primary">Save</button>{saved && <span> Saved</span>}
      {settings.notDinner.length > 0 && (
        <button type="button" onClick={() => onSave({ ...settings, notDinner: [] })}>Allow all {settings.notDinner.length} "not a dinner" recipes again</button>
      )}
    </form>
  );
}
