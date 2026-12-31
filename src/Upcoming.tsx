import { useRef, useState, type KeyboardEvent } from 'react';
import { nightLabel, type Upcoming } from './core/upcoming';
import type { Recipe } from './core/types';
import type { PhotoStore } from './data/photos';
import { Thumb } from './ui';

/** Tonight's dinner above the library, with the next ones a swipe away. It opens on the soonest. */
export function UpcomingDinners({ dinners, today, photos, onOpen }: { dinners: Upcoming[]; today: string; photos: PhotoStore; onOpen: (r: Recipe) => void }) {
  const [at, setAt] = useState(0); // the dinner in view
  const slides = useRef<HTMLDivElement>(null);
  const many = dinners.length > 1;
  const pictured = dinners.some((d) => d.recipe.photoCount);
  const shown = Math.min(at, dinners.length - 1);

  // Slides are a full width plus the gap apart.
  const step = (el: HTMLDivElement) => el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
  const go = (i: number) => {
    const el = slides.current;
    if (!el) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: Math.max(0, Math.min(i, dinners.length - 1)) * step(el), behavior: smooth ? 'smooth' : 'auto' });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!by || !many) return;
    e.preventDefault();
    go(shown + by);
  };

  return (
    <section className="upcoming" aria-roledescription="carousel" aria-label="Upcoming dinners" onKeyDown={onKeyDown}>
      <div className="nights" ref={slides} onScroll={(e) => { const el = e.currentTarget; if (el.clientWidth) setAt(Math.round(el.scrollLeft / step(el))); }}>
        {dinners.map(({ date, recipe }, i) => (
          <button key={`${date} ${recipe.id}`} className={pictured ? 'tonight pictured' : 'tonight'} onClick={() => onOpen(recipe)} onFocus={() => { if (i !== shown) go(i); }}>
            {pictured && <Thumb store={photos} id={recipe.id} title={recipe.title} count={recipe.photoCount} large />}
            <small>{nightLabel(date, today)}</small>
            <b>{recipe.title}</b>
          </button>
        ))}
      </div>
      {many && (
        <div className="nights-nav">
          <button aria-label="Previous dinner" disabled={shown <= 0} onClick={() => go(shown - 1)}>‹</button>
          <span aria-live="polite">{shown + 1} of {dinners.length}</span>
          <button aria-label="Next dinner" disabled={shown >= dinners.length - 1} onClick={() => go(shown + 1)}>›</button>
        </div>
      )}
    </section>
  );
}
