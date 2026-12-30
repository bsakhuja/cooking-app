import { useState } from 'react';
import type { Units } from './core/units';

const KEY = 'units';

/** Remembered on this device only, since each cook may prefer their own. */
export function useUnits(): [Units, (u: Units) => void] {
  const [units, setUnits] = useState<Units>(() => {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === 'us' || saved === 'metric' ? saved : 'written';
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
      <option value="written">Units as written</option>
      <option value="us">US units</option>
      <option value="metric">Metric units</option>
    </select>
  );
}
