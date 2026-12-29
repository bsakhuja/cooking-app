import { useEffect, useState } from 'react';
import type { PhotoStore } from './data/photos';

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
