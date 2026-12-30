import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { removePhoto, shrinkBlob, type PhotoStore } from './data/photos';

interface Props {
  store: PhotoStore;
  recipeId: string;
  count: number;
  onCount: (count: number) => Promise<void>;
}

/** A recipe's pictures, swiped or clicked through, each enlargeable and removable, plus a button to add one after them. */
export function Photos({ store, recipeId, count, onCount }: Props) {
  const [shown, setShown] = useState<{ n: number; url: string }[]>([]);
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [at, setAt] = useState(0); // the photo in view
  const [zoomed, setZoomed] = useState<string>(); // the photo open full screen
  const slides = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const current = shown[Math.min(at, shown.length - 1)];
  const many = shown.length > 1;

  // The photos are reloaded after an add or remove, so scroll back to where we were.
  useLayoutEffect(() => {
    const el = slides.current;
    if (el) el.scrollLeft = Math.min(at, shown.length - 1) * el.clientWidth;
    // Only on reload: while swiping, the scroll position is what sets `at`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const go = (i: number) => {
    const el = slides.current;
    if (!el) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: Math.max(0, Math.min(i, shown.length - 1)) * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  };
  const onScroll = () => {
    const el = slides.current;
    if (!el?.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i === at) return;
    setAt(i);
    setConfirming(null);
  };
  useEffect(() => {
    if (zoomed) viewer.current?.showModal();
  }, [zoomed]);
  const enlarge = () => setZoomed(current?.url);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target === slides.current && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      enlarge();
      return;
    }
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step || !many) return;
    e.preventDefault();
    go(at + step);
  };

  useEffect(() => {
    if (busy) return; // files are being renumbered
    let gone = false;
    let made: { n: number; url: string }[] = [];
    Promise.all(Array.from({ length: count }, (_, n) => store.get(recipeId, n)))
      .then((blobs) => {
        if (gone) return;
        made = blobs.flatMap((b, n) => (b ? [{ n, url: URL.createObjectURL(b) }] : []));
        setShown(made);
      })
      .catch(() => { /* a missing photo should not block the recipe */ });
    return () => {
      gone = true;
      made.forEach((p) => URL.revokeObjectURL(p.url));
      setShown([]);
    };
  }, [store, recipeId, count, busy]);

  async function run(label: string, failed: string, action: () => Promise<void>) {
    setBusy(label);
    setConfirming(null);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(`${failed}: ${(e as Error).message}`);
    }
    setBusy('');
  }

  const add = (file: File) => run('add', 'Photo not added', async () => {
    await store.put(recipeId, count, await shrinkBlob(file));
    await onCount(count + 1);
    setAt(count); // show the new one
  });
  const remove = (n: number) => run('remove', 'Photo not removed', () => removePhoto(store, recipeId, n, count, onCount));

  return (
    <>
      {current && (
        <div className="carousel" role="group" aria-roledescription="carousel" aria-label="Recipe photos" onKeyDown={onKeyDown}>
          <div className={many ? 'slides many' : 'slides'} ref={slides} onScroll={onScroll} onClick={enlarge}
            role="button" tabIndex={0} aria-label={many ? `Enlarge photo ${Math.min(at, shown.length - 1) + 1} of ${shown.length}` : 'Enlarge photo'}>
            {shown.map((p, i) => <img key={p.url} className="photo" src={p.url} alt={`Photo ${i + 1} of ${shown.length}`} draggable={false} />)}
          </div>
          {many && <>
            <button className="arrow prev" aria-label="Previous photo" disabled={at <= 0} onClick={() => go(at - 1)}>‹</button>
            <button className="arrow next" aria-label="Next photo" disabled={at >= shown.length - 1} onClick={() => go(at + 1)}>›</button>
            <span className="count" aria-live="polite">{Math.min(at, shown.length - 1) + 1} / {shown.length}</span>
          </>}
          {confirming === current.n
            ? <><button className="keep" onClick={() => setConfirming(null)}>Keep it</button><button className="remove" onClick={() => remove(current.n)}>Delete this photo</button></>
            : <button className="remove" onClick={() => setConfirming(current.n)}>Remove photo</button>}
        </div>
      )}
      {zoomed && (
        // Tapping anywhere closes it; so does Escape.
        <dialog className="viewer" ref={viewer} aria-label="Full photo" onClick={() => viewer.current?.close()} onClose={() => setZoomed(undefined)}>
          <img src={zoomed} alt="" />
          <button>Close</button>
        </dialog>
      )}
      {busy === 'remove' && <p>Removing photo…</p>}
      <label className="btn">{busy === 'add' ? 'Adding photo…' : 'Add photo'}
        <input type="file" accept="image/*" hidden disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f); }} />
      </label>
      {error && <p className="msg">{error}</p>}
    </>
  );
}
