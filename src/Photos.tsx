import { useEffect, useState } from 'react';
import { removePhoto, shrinkBlob, type PhotoStore } from './data/photos';

interface Props {
  store: PhotoStore;
  recipeId: string;
  count: number;
  onCount: (count: number) => Promise<void>;
}

/** A recipe's pictures, each removable, plus a button to add one after them. */
export function Photos({ store, recipeId, count, onCount }: Props) {
  const [shown, setShown] = useState<{ n: number; url: string }[]>([]);
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState<number | null>(null);
  const [error, setError] = useState('');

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
  });
  const remove = (n: number) => run('remove', 'Photo not removed', () => removePhoto(store, recipeId, n, count, onCount));

  return (
    <>
      {shown.map((p) => (
        <figure key={p.url}>
          <img className="photo" src={p.url} alt="" />
          {confirming === p.n
            ? <><button onClick={() => remove(p.n)}>Delete this photo</button>{' '}<button onClick={() => setConfirming(null)}>Keep it</button></>
            : <button onClick={() => setConfirming(p.n)}>Remove photo</button>}
        </figure>
      ))}
      {busy === 'remove' && <p>Removing photo…</p>}
      <label className="btn">{busy === 'add' ? 'Adding photo…' : 'Add photo'}
        <input type="file" accept="image/*" hidden disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f); }} />
      </label>
      {error && <p className="msg">{error}</p>}
    </>
  );
}
