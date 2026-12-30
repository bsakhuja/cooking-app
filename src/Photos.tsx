import { useEffect, useState } from 'react';
import { shrinkBlob, type PhotoStore } from './data/photos';

export function Photos({ store, recipeId, count }: { store: PhotoStore; recipeId: string; count: number }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    let made: string[] = [];
    Promise.all(Array.from({ length: count }, (_, n) => store.get(recipeId, n)))
      .then((blobs) => {
        if (gone) return;
        made = blobs.flatMap((b) => (b ? [URL.createObjectURL(b)] : []));
        setUrls(made);
      })
      .catch(() => { /* a missing photo should not block the recipe */ });
    return () => {
      gone = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [store, recipeId, count]);
  return <>{urls.map((u) => <img key={u} className="photo" src={u} alt="" />)}</>;
}

/** Adds a picture after the ones the recipe already has. */
export function AddPhoto({ store, recipeId, count, onAdded }: { store: PhotoStore; recipeId: string; count: number; onAdded: (count: number) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(file: File) {
    setBusy(true);
    setError('');
    try {
      await store.put(recipeId, count, await shrinkBlob(file));
      await onAdded(count + 1);
    } catch (e) {
      setError(`Photo not added: ${(e as Error).message}`);
    }
    setBusy(false);
  }

  return (
    <>
      <label className="btn">{busy ? 'Adding photo…' : 'Add photo'}
        <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f); }} />
      </label>
      {error && <p className="msg">{error}</p>}
    </>
  );
}
