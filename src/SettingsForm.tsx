import { useState } from 'react';
import type { Settings } from './core/planner';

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
      onSave({
        ...settings,
        nightsPerWeek: Number(f.get('nightsPerWeek')),
        newPerWeek: Number(f.get('newPerWeek')),
        excludeWeeks: Number(f.get('excludeWeeks')),
        proteins: list(String(f.get('proteins'))),
        avoid: list(String(f.get('avoid'))),
        location: String(f.get('location')).trim(),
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
      <button>Save</button>{saved && <span> Saved</span>}
      {settings.notDinner.length > 0 && (
        <button type="button" onClick={() => onSave({ ...settings, notDinner: [] })}>Allow all {settings.notDinner.length} "not a dinner" recipes again</button>
      )}
    </form>
  );
}
