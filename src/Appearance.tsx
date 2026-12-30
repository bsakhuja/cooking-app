import { useState } from 'react';

type Theme = 'auto' | 'light' | 'dark';
const CHOICES: [Theme, string][] = [['auto', 'Match device'], ['light', 'Light'], ['dark', 'Dark']];

// Set up by public/theme.js.
declare global {
  interface Window { theme: { get: () => Theme; set: (theme: Theme) => void } }
}

export function Appearance() {
  const [theme, setTheme] = useState(() => window.theme.get());
  return (
    <section className="settings appearance">
      <h2>Appearance</h2>
      <div className="chips" role="group" aria-label="Appearance">
        {CHOICES.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={theme === value} onClick={() => { window.theme.set(value); setTheme(value); }}>{label}</button>
        ))}
      </div>
    </section>
  );
}
