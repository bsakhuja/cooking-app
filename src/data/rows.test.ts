import { expect, it } from 'vitest';
import { SAMPLE_LOG, SAMPLE_RECIPES } from '../core/sample';
import { fromLog, fromRecipe, toLog, toRecipe } from './rows';

it('round-trips recipes and log entries', () => {
  expect(toRecipe(fromRecipe(SAMPLE_RECIPES[0], 'h'))).toEqual({ ...SAMPLE_RECIPES[0], markedCooked: false });
  expect(toLog(fromLog(SAMPLE_LOG[0], 'h'))).toEqual(SAMPLE_LOG[0]);
});
