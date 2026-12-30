import { useState } from 'react';
import type { Units } from './core/units';

const KEY = 'units';
const LABEL: Record<Units, string> = {
  written: 'Units as written',
  us: 'US units',
  metric: 'Metric units',
  grams: 'Weight in grams',
  ounces: 'Weight in ounces',
};

/** Remembered on this device only, since each cook may prefer their own. */
export function useUnits(): [Units, (u: Units) => void] {
  const [units, setUnits] = useState<Units>(() => {
    try {
      const saved = localStorage.getItem(KEY);
      return saved && saved in LABEL ? (saved as Units) : 'written';
    } catch { return 'written'; }
  });
  return [units, (u) => {
    setUnits(u);
    try { localStorage.setItem(KEY, u); } catch { /* private mode: keep it for this visit */ }
  }];
}

export function UnitSelect({ units, onChange }: { units: Units; onChange: (u: Units) => void }) {
  return (
    <select value={units} onChange={(e) => onChange(e.target.value as Units)} aria-label="Units">
      {Object.entries(LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  );
}
