import { useEffect, useState } from 'react';

/** Things to try, shown in turn in an empty search box. The iOS app has the same list in SearchField.swift. */
export const EXAMPLES = ['quick chicken', 'something new', 'no mushrooms', 'favorites under an hour', 'tofu or chickpeas'];

export function SearchInput({ value, onChange, autoFocus }: { value: string; onChange: (q: string) => void; autoFocus?: boolean }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (value || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setN((i) => i + 1), 3000);
    return () => clearInterval(timer);
  }, [value]);
  return (
    <span className="search-box">
      <input className="search" type="search" autoFocus={autoFocus} aria-label="Search recipes" value={value} onChange={(e) => onChange(e.target.value)} />
      {!value && (
        <span className="hint" aria-hidden="true">
          Try <span className="roll">
            {/* The one leaving and the one arriving, so both move up together. */}
            {n > 0 && <span key={`out${n}`} className="out">“{EXAMPLES[(n - 1) % EXAMPLES.length]}”</span>}
            <span key={n} className={n > 0 ? 'in' : undefined}>“{EXAMPLES[n % EXAMPLES.length]}”</span>
          </span>
        </span>
      )}
    </span>
  );
}
