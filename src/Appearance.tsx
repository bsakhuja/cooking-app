import { useState } from 'react';

const CHOICES = [['', 'System'], ['light', 'Light'], ['dark', 'Dark']] as const;

const saved = () => {
  try { return localStorage.getItem('theme') ?? ''; } catch { return ''; }
};

/** Light or dark on this device; public/theme.js applies it. */
export function Appearance() {
  const [choice, setChoice] = useState(saved);
  const pick = (next: string) => {
    try {
      if (next) localStorage.setItem('theme', next);
      else localStorage.removeItem('theme');
    } catch { return; /* storage blocked: stays on the device's setting */ }
    setChoice(next);
    dispatchEvent(new Event('themechange'));
  };
  return (
    <div className="appearance" role="group" aria-label="Appearance">
      <b>Appearance</b>
      <div className="chips">
        {CHOICES.map(([value, label]) => <button key={label} type="button" aria-pressed={choice === value} onClick={() => pick(value)}>{label}</button>)}
      </div>
    </div>
  );
}
