/// <reference types="node" />
import { deflateRawSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseCrouton } from './crouton';
import { minutesIn, recipesInFile } from './recipe-file';

const file = (name: string, data: unknown) => {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data));
  return { name, arrayBuffer: async () => new Uint8Array(bytes).buffer };
};

/** Enough of a zip for the reader: local headers, the directory and its end. */
function zip(entries: Record<string, Buffer>) {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(entries)) {
    const packed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    directory.push(central, Buffer.from(name));
    parts.push(local, Buffer.from(name), packed);
    offset += 30 + name.length + packed.length;
  }
  const size = directory.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...directory, end]);
}

const read = async (f: ReturnType<typeof file>) => parseCrouton(await recipesInFile(f)).recipes;

describe('recipesInFile', () => {
  it('passes Crouton files through', async () => {
    const crumb = { uuid: 'A', name: 'Toast', ingredients: [], steps: [] };
    expect(await recipesInFile(file('toast.crumb', crumb))).toEqual([crumb]);
  });

  it('reads a Paprika export', async () => {
    const soup = {
      uid: 'P1', name: 'Soup', ingredients: '# Base\n2 cups stock\nSalt', directions: 'Boil.\n\nServe.', servings: 'Serves 4',
      prep_time: '10 mins', cook_time: '1 hr', categories: ['Dinner'], rating: 4, source: 'Gran', photo_data: 'aGk=',
    };
    const data = zip({ 'Soup.paprikarecipe': gzipSync(JSON.stringify(soup)) });
    const [r] = await read(file('My Recipes.paprikarecipes', data));
    expect(r).toMatchObject({
      title: 'Soup', sourceName: 'Gran', servings: 4, totalMinutes: 70, tags: ['Dinner'], rating: 4, steps: ['Boil.', 'Serve.'],
      ingredients: [{ name: 'Base', section: true }, { name: 'stock', quantity: '2 cups' }, { name: 'Salt' }],
    });
    const [again] = await recipesInFile(file('again.paprikarecipes', data));
    expect(again).toMatchObject({ uuid: r.id, images: ['aGk='] });
  });

  it('reads Mela files, one or many', async () => {
    const pie = {
      id: 'example.com/pie', title: 'Pie', link: 'https://example.com/pie', ingredients: '200g flour',
      instructions: '# Crust\nMix.', yield: '6', totalTime: '45 min', categories: ['Dessert'], images: [],
    };
    for (const f of [file('pie.melarecipe', pie), file('all.melarecipes', zip({ 'pie.melarecipe': Buffer.from(JSON.stringify(pie)) }))]) {
      const [r] = await read(f);
      expect(r).toMatchObject({ title: 'Pie', sourceUrl: pie.link, sourceName: 'example.com', totalMinutes: 45, steps: ['## Crust', 'Mix.'] });
      expect(r.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    }
  });

  it('reads schema.org recipe JSON', async () => {
    const ld = { '@context': 'https://schema.org', '@type': 'Recipe', name: 'Dal', recipeIngredient: ['1 cup lentils'], recipeInstructions: 'Simmer.', totalTime: 'PT30M' };
    const [r] = await read(file('dal.json', ld));
    expect(r).toMatchObject({ title: 'Dal', totalMinutes: 30, ingredients: [{ name: 'lentils', quantity: '1 cup' }], steps: ['Simmer.'] });
  });

  it('refuses a file it cannot read', async () => {
    await expect(recipesInFile(file('x.paprikarecipes', Buffer.from('nope, not a zip at all, sorry')))).rejects.toThrow();
  });

  it('reads times written as text', () => {
    expect(['1 hr 30 min', '45 minutes', '20', '1.5 hours', 'overnight'].map(minutesIn)).toEqual([90, 45, 20, 90, 0]);
  });
});
