import { useEffect, useRef, useState } from 'react';
import { shrinkBlob, type PhotoStore } from './data/photos';

const ICONS = {
  Recipes: 'M4 5h16v14H4z M12 5v14',
  Week: 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5',
  History: 'M12 4a8 8 0 100 16 8 8 0 000-16z M12 8v4l3 2',
  Groceries: 'M5 8h14l-1.5 12h-11z M9 8a3 4 0 016 0',
  Settings: 'M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M5.6 18.4l2.1-2.1 M16.3 7.7l2.1-2.1',
};
export type IconName = keyof typeof ICONS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <path d={ICONS[name]} />
  </svg>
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
