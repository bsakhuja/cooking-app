import { useEffect, useState } from 'react';

const LINES = ['Zesting the lemons…', 'Warming up the pan…', 'Sharpening the knives…', 'Tasting for salt…', 'Raiding the spice drawer…', 'Squeezing in some lime…'];

const SEGMENTS = [0, 45, 90, 135, 180, 225, 270, 315];

/** A spinning citrus slice. `full` centres it on an otherwise empty screen. */
export function Loading({ full }: { full?: boolean }) {
  const [line, setLine] = useState(() => Math.floor(Math.random() * LINES.length));
  useEffect(() => {
    const t = window.setInterval(() => setLine((n) => n + 1), 1600);
    return () => clearInterval(t);
  }, []);

  return (
    <div className={full ? 'loading full' : 'loading'} role="status" aria-label="Loading">
      <div className="citrus" aria-hidden="true">
        <svg viewBox="-60 -60 120 120">
          <g className="zest">
            <path d="M-50 -22q4-9 12-10" /><path d="M40 -40q9 3 11 11" /><path d="M48 30q-2 9-11 12" /><path d="M-34 45q-9-2-12-10" />
          </g>
          <g className="slice">
            <circle r="38" fill="#ffc21f" />
            <circle r="33" fill="#fff6cf" />
            {SEGMENTS.map((a) => <path key={a} transform={`rotate(${a})`} d="M0 -7L-8.5 -26Q0 -31 8.5 -26Z" fill="#ffd12e" stroke="#ffd12e" strokeWidth="2" strokeLinejoin="round" />)}
          </g>
        </svg>
      </div>
      <p key={line} aria-hidden="true">{LINES[line % LINES.length]}</p>
    </div>
  );
}
