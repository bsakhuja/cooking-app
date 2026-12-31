import { useEffect, useState } from 'react';

const LINES = ['Letting it simmer…', 'Ripening the figs…', 'Warming up the pan…', 'Sharpening the knives…', 'Tasting for salt…', 'Raiding the spice drawer…'];

const BUBBLES = [[-30, 4, 0], [-20, 2.6, 0.5], [24, 3.4, 0.25], [33, 2.4, 0.8]];

/** A fig bobbing in a simmering pot. `full` centres it on an otherwise empty screen. */
export function Loading({ full }: { full?: boolean }) {
  const [line, setLine] = useState(() => Math.floor(Math.random() * LINES.length));
  useEffect(() => {
    const t = window.setInterval(() => setLine((n) => n + 1), 1600);
    return () => clearInterval(t);
  }, []);

  return (
    <div className={full ? 'loading full' : 'loading'} role="status" aria-label="Loading">
      <svg className="simmer" viewBox="-60 -54 120 102" aria-hidden="true">
        <g className="bob">
          <g transform="translate(0 -12) scale(.62)">
            <path d="M0 -34C3 -24 8 -20 16 -13C28 -3 34 5 34 16C34 32 19 40 0 40C-19 40 -34 32 -34 16C-34 5 -28 -3 -16 -13C-8 -20 -3 -24 0 -34Z" style={{ fill: 'var(--fig)' }} />
            <path d="M2 -32Q14 -46 28 -41Q18 -29 2 -32Z" fill="#8fb070" />
          </g>
        </g>
        <path d="M-42 2H42V26Q42 44 24 44H-24Q-42 44 -42 26Z" style={{ fill: 'var(--acc)' }} />
        <g style={{ fill: 'var(--acc)' }}><rect x="-57" y="8" width="17" height="7" rx="3.5" /><rect x="40" y="8" width="17" height="7" rx="3.5" /></g>
        <rect x="-48" y="-2" width="96" height="8" rx="4" style={{ fill: 'var(--rose)' }} />
        {BUBBLES.map(([x, r, d]) => <circle key={x} className="bubble" style={{ animationDelay: `${d}s`, fill: 'var(--rose)' }} cx={x} cy="-4" r={r} />)}
        <path className="steam" d="M-28 -24q-7 -8 0 -15t0 -13" />
        <path className="steam" style={{ animationDelay: '.7s' }} d="M28 -24q-7 -8 0 -15t0 -13" />
      </svg>
      <p key={line} aria-hidden="true">{LINES[line % LINES.length]}</p>
    </div>
  );
}
