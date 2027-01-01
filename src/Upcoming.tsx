import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { nightLabel, type Upcoming } from './core/upcoming';
import type { Recipe } from './core/types';
import type { PhotoStore } from './data/photos';
import { Thumb } from './ui';

/** How long each dinner stays before the next one. */
const DWELL_MS = 6000;

/** Tonight's dinner, with the next ones a swipe away. It opens on the soonest. */
export function UpcomingDinners({ dinners, today, photos, onOpen, onCook }: {
  dinners: Upcoming[]; today: string; photos: PhotoStore; onOpen: (r: Recipe) => void; onCook: (r: Recipe) => void;
}) {
  const [at, setAt] = useState(0); // the dinner in view
  const slides = useRef<HTMLDivElement>(null);
  const many = dinners.length > 1;
  const pictured = dinners.some((d) => d.recipe.photoCount);
  const shown = Math.min(at, dinners.length - 1);
  // It moves along by itself until someone takes over, and waits while the mouse is over it.
  const [takenOver, setTakenOver] = useState(false);
  const [hover, setHover] = useState(false);
  const rotating = many && !takenOver && !hover && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Slides are a full width plus the gap apart.
  const step = (el: HTMLDivElement) => el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
  const go = (i: number) => {
    const el = slides.current;
    if (!el) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: Math.max(0, Math.min(i, dinners.length - 1)) * step(el), behavior: smooth ? 'smooth' : 'auto' });
  };
  // Each card gets its full time: the wait starts over whenever the card changes.
  useEffect(() => {
    if (!rotating) return;
    const timer = setInterval(() => {
      const el = slides.current;
      // Not while it is scrolled away or in a hidden tab, so it is still where it was on return.
      if (el && !document.hidden && el.getBoundingClientRect().bottom > 0) go((shown + 1) % dinners.length);
    }, DWELL_MS);
    return () => clearInterval(timer);
  });
  const onKeyDown = (e: KeyboardEvent) => {
    setTakenOver(true);
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!by || !many) return;
    e.preventDefault();
    go(shown + by);
  };

  return (
    <section className="upcoming" aria-roledescription="carousel" aria-label="Upcoming dinners" onKeyDown={onKeyDown}
      onPointerDown={() => setTakenOver(true)} onFocus={() => setTakenOver(true)} onWheel={(e) => { if (e.deltaX) setTakenOver(true); }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)}>
      <div className="nights" ref={slides} onScroll={(e) => { const el = e.currentTarget; if (el.clientWidth) setAt(Math.round(el.scrollLeft / step(el))); }}>
        {dinners.map(({ date, recipe }, i) => (
          <button key={`${date} ${recipe.id}`} className={pictured ? 'tonight pictured' : 'tonight'} onClick={() => onOpen(recipe)} onFocus={() => { if (i !== shown) go(i); }}>
            {pictured && <Thumb store={photos} id={recipe.id} title={recipe.title} count={recipe.photoCount} large />}
            <small>{[nightLabel(date, today), recipe.totalMinutes && `${recipe.totalMinutes} min`].filter(Boolean).join(' · ')}</small>
            <b>{recipe.title}</b>
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="primary" onClick={() => onCook(dinners[shown].recipe)}>Start cooking</button>
        <button onClick={() => onOpen(dinners[shown].recipe)}>Recipe</button>
      </div>
      {many && (
        <div className="nights-nav">
          <button aria-label="Previous dinner" disabled={shown <= 0} onClick={() => go(shown - 1)}>‹</button>
          <span aria-live={rotating ? 'off' : 'polite'}>{shown + 1} of {dinners.length}</span>
          <button aria-label="Next dinner" disabled={shown >= dinners.length - 1} onClick={() => go(shown + 1)}>›</button>
        </div>
      )}
    </section>
  );
}
