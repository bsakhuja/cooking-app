import { describe, expect, it } from 'vitest';
import { removePhoto, type PhotoStore } from './photos';

function fake(names: string[], failDelete = false) {
  const files = new Map(names.map((x, n) => [n, new Blob([x])]));
  const store: PhotoStore = {
    put: async (_id, n, b) => void files.set(n, b),
    get: async (_id, n) => files.get(n),
    delete: async (_id, n) => { if (failDelete) throw new Error('no'); files.delete(n); },
  };
  const list = async (count: number) => Promise.all(Array.from({ length: count }, (_, n) => files.get(n)!.text()));
  return { files, store, list };
}

describe('removing a photo', () => {
  it('moves later photos down and deletes the spare file', async () => {
    for (const [n, left] of [[0, ['b', 'c']], [1, ['a', 'c']], [2, ['a', 'b']]] as const) {
      const f = fake(['a', 'b', 'c']);
      let count = 3;
      await removePhoto(f.store, 'r', n, count, async (c) => void (count = c));
      expect([count, await f.list(count), f.files.size]).toEqual([2, left, 2]);
    }
  });
  it('keeps the right photos if the last delete fails', async () => {
    const f = fake(['a', 'b'], true);
    let count = 2;
    await expect(removePhoto(f.store, 'r', 0, count, async (c) => void (count = c))).rejects.toThrow();
    expect(await f.list(count)).toEqual(['b']);
  });
});
