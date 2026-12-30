import { expect, it } from 'vitest';
import { addTags } from './Tags';

it('adds typed tags once, with the spelling already in use', () => {
  expect(addTags('soup', 'chicken, SOUP, ', ['Chicken'])).toBe('soup, Chicken');
  expect(addTags('beef,  slow', '', [])).toBe('beef,  slow'); // untouched stays untouched
});
