import { useState } from 'react';

const THEMES = [['', 'Ripe'], ['orchard', 'Orchard'], ['flame', 'Flame']] as const;
const MODES = [['', 'System'], ['light', 'Light'], ['dark', 'Dark']] as const;

/** A choice kept on this device. An empty value is the default; public/theme.js applies it. */
function useSaved(key: 'palette' | 'theme') {
  const [value, setValue] = useState(() => {
    try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
  });
  const pick = (next: string) => {
    try {
      if (next) localStorage.setItem(key, next);
      else localStorage.removeItem(key);
    } catch { return; /* storage blocked: stays on the default */ }
    setValue(next);
    dispatchEvent(new Event('themechange'));
  };
  return [value, pick] as const;
}

function Choice({ label, options, saved: [value, pick] }: { label: string; options: readonly (readonly [string, string])[]; saved: ReturnType<typeof useSaved> }) {
  return (
    <>
      <b>{label}</b>
      <div className="chips" role="group" aria-label={label}>
        {options.map(([v, name]) => <button key={name} type="button" aria-pressed={value === v} onClick={() => pick(v)}>{name}</button>)}
      </div>
    </>
  );
}

export function Appearance() {
  return (
    <div className="appearance">
      <Choice label="Theme" options={THEMES} saved={useSaved('palette')} />
      <Choice label="Appearance" options={MODES} saved={useSaved('theme')} />
    </div>
  );
}
