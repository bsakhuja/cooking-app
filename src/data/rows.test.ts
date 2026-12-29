import { expect, it } from 'vitest';
import { SAMPLE_LOG, SAMPLE_RECIPES } from '../core/sample';
import { fromLog, fromRecipe, fromWeek, toLog, toRecipe, toWeek } from './rows';

it('round-trips recipes and log entries', () => {
  expect(toRecipe(fromRecipe(SAMPLE_RECIPES[0], 'h'))).toEqual({ ...SAMPLE_RECIPES[0], markedCooked: false });
  expect(toLog(fromLog(SAMPLE_LOG[0], 'h'))).toEqual(SAMPLE_LOG[0]);
});

it('round-trips a week draft', () => {
  const week = { guests: 'Sam', dinnersOut: ['2027-01-05'], draft: [{ date: '2027-01-04', recipeId: 'a', reason: 'x' }] };
  expect(toWeek(fromWeek('2027-01-04', week, false, 'h'))).toEqual(week);
});
