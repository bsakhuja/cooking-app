import { idbGet, idbPut } from './idb';

export interface PhotoStore {
  put(recipeId: string, n: number, photo: Blob): Promise<void>;
  get(recipeId: string, n: number): Promise<Blob | undefined>;
}

export const localPhotos: PhotoStore = {
  put: (id, n, photo) => idbPut('photos', `${id}/${n}`, photo),
  get: (id, n) => idbGet<Blob>('photos', `${id}/${n}`),
};

/** Longest side 1200px, JPEG. Crouton originals average ~500 KB each; this keeps the library small. */
export async function shrink(base64: string, max = 1200): Promise<Blob> {
  return shrinkBlob(await (await fetch(`data:image/jpeg;base64,${base64}`)).blob(), max);
}

export async function shrinkBlob(original: Blob, max = 1200): Promise<Blob> {
  const bitmap = await createImageBitmap(original);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const small = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
  return scale === 1 && original.type === 'image/jpeg' && original.size < small.size ? original : small;
}
