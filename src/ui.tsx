import { useEffect, useRef, useState } from 'react';
import { shrinkBlob, type PhotoStore } from './data/photos';

// Tab icons drawn as kitchen objects, in their own colors whatever the theme.
const shade = (id: string, top: string, bottom: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
);

const ICONS = {
  Home: <>
    <defs>{shade('tab-roof', '#a34a8a', '#5a2550')}</defs>
    <path d="M13 29h38v27a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3z" fill="#f3e3cc" />
    <rect x="42" y="11" width="7" height="13" fill="#5a2550" />
    <path d="M6 31 32 8l26 23-4 5-22-19-22 19z" fill="url(#tab-roof)" stroke="#ffffff40" />
    <path d="M26 59V44a6 6 0 0 1 12 0v15z" fill="#b3264f" />
    <circle cx="34" cy="50" r="1.6" fill="#f7ecd6" />
  </>,
  Recipes: <>
    <defs>{shade('tab-book', '#a34a8a', '#5a2550')}</defs>
    <rect x="12" y="10" width="42" height="48" rx="4" fill="#2f1029" />
    <path d="M14 52h40v5H16q-4 0-2-5z" fill="#f3e9d8" />
    <rect x="10" y="6" width="42" height="47" rx="4" fill="url(#tab-book)" stroke="#ffffff40" />
    <rect x="17" y="6" width="3" height="47" fill="#00000040" />
    <rect x="25" y="15" width="21" height="13" rx="2" fill="#f7ecd6" />
    <path d="M29 20h13M29 24h9" stroke="#8a6d55" strokeWidth="1.5" />
    <path d="M40 53v9l4-3 4 3v-9z" fill="#c0395e" />
  </>,
  Week: <>
    <defs>{shade('tab-page', '#ffffff', '#e9e1d6')}</defs>
    <rect x="9" y="12" width="46" height="46" rx="5" fill="url(#tab-page)" stroke="#b9ab9a" />
    <path d="M9 17q0-5 5-5h36q5 0 5 5v9H9z" fill="#c0395e" />
    <g fill="#8d8d95"><rect x="20" y="6" width="4" height="12" rx="2" /><rect x="40" y="6" width="4" height="12" rx="2" /></g>
    {[31, 40, 49].flatMap((y) => [16, 28, 40].map((x) => <rect key={`${x} ${y}`} x={x} y={y} width="8" height="7" rx="1.5" fill={x === 28 && y === 40 ? '#4a1d42' : '#d5cabb'} />))}
  </>,
  Groceries: <>
    <defs>{shade('tab-bag', '#d9ad74', '#ac7a45')}</defs>
    <path d="M22 26q-6-16 4-20 6 8 0 20z" fill="#6f9a4a" />
    <circle cx="40" cy="20" r="9" fill="#d6453d" />
    <path d="M32 26l8-20q6-2 7 3L38 28z" fill="#e2b25a" />
    <path d="M13 22l5 4 5-4 5 4 5-4 5 4 5-4 5 4 4-4-3 36q0 2-3 2H19q-3 0-3-2z" fill="url(#tab-bag)" />
    <path d="M42 30l8-6-3 36h-5z" fill="#00000022" />
  </>,
  History: <>
    <defs>{shade('tab-timer', '#f4d28b', '#b9873a')}</defs>
    <rect x="27" y="3" width="10" height="8" rx="2" fill="#8d8d95" />
    <circle cx="32" cy="36" r="25" fill="url(#tab-timer)" />
    <circle cx="32" cy="36" r="19" fill="#fffaf0" />
    <path d="M32 22v3M32 47v3M18 36h3M43 36h3" stroke="#6e566d" strokeWidth="2" />
    <path d="M32 36V26M32 36l9 5" stroke="#4a1d42" strokeWidth="3.5" strokeLinecap="round" />
    <circle cx="32" cy="36" r="3" fill="#c0395e" />
  </>,
  Settings: <>
    <defs>{shade('tab-gear', '#d9dbe2', '#868a96')}</defs>
    <g fill="url(#tab-gear)" stroke="#62666f" strokeWidth="1.5">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <rect key={a} x="27.5" y="5" width="9" height="12" rx="2.5" transform={`rotate(${a} 32 32)`} />)}
      <circle cx="32" cy="32" r="20" />
    </g>
    <circle cx="32" cy="32" r="8" style={{ fill: 'var(--bg)' }} stroke="#62666f" strokeWidth="2.5" />
  </>,
};
export type IconName = keyof typeof ICONS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg aria-hidden="true" width="30" height="30" viewBox="0 0 64 64">{ICONS[name]}</svg>
);

// Small copies of first photos, kept so that switching tabs does not download them again.
const caches = new WeakMap<PhotoStore, Map<string, Promise<string | undefined>>>();
const LIMIT = 200;

function thumbUrl(store: PhotoStore, id: string): Promise<string | undefined> {
  const cache = caches.get(store) ?? new Map<string, Promise<string | undefined>>();
  caches.set(store, cache);
  let url = cache.get(id);
  if (!url) {
    url = store.get(id, 0).then(async (blob) => (blob ? URL.createObjectURL(await shrinkBlob(blob, 500).catch(() => blob)) : undefined));
    url.catch(() => cache.delete(id)); // try again next time
  } else cache.delete(id); // move to the newest end
  cache.set(id, url);
  if (cache.size > LIMIT) {
    const [oldest, gone] = cache.entries().next().value!;
    cache.delete(oldest);
    void gone.then((u) => u && URL.revokeObjectURL(u), () => {});
  }
  return url;
}

/** Call when a recipe's photos change. */
export const forgetThumb = (store: PhotoStore, id: string) => { caches.get(store)?.delete(id); };

/** A recipe's first photo, loaded only once it is near the screen. Without one, its initial. */
export function Thumb({ store, id, title, count, large }: { store: PhotoStore; id: string; title: string; count?: number; large?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    setUrl(undefined);
    const el = box.current;
    if (!count || !el) return;
    let gone = false;
    let wait: number | undefined;
    let own: string | undefined;
    // A large picture uses the stored photo (not the small cached copy) and frees it when it goes.
    if (large) {
      store.get(id, 0).then((blob) => { if (!gone && blob) setUrl((own = URL.createObjectURL(blob))); }, () => { /* the initial stays */ });
      return () => { gone = true; if (own) URL.revokeObjectURL(own); };
    }
    const seen = new IntersectionObserver(([entry]) => {
      clearTimeout(wait);
      if (!entry.isIntersecting) return;
      // A short pause, so scrolling quickly past does not start downloads.
      wait = window.setTimeout(() => {
        seen.disconnect();
        thumbUrl(store, id).then((u) => { if (!gone) setUrl(u); }, () => { /* the initial stays */ });
      }, 120);
    }, { rootMargin: '300px' });
    seen.observe(el);
    return () => { gone = true; clearTimeout(wait); seen.disconnect(); };
  }, [store, id, count, large]);

  return <span ref={box} className="thumb">{url ? <img src={url} alt="" /> : <span aria-hidden="true">{title.trim().charAt(0).toUpperCase()}</span>}</span>;
}
