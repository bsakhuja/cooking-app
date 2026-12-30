import { describe, expect, it } from 'vitest';
import { dueCooks, handledThrough } from './autolog';
import { DEFAULT_SETTINGS } from './planner';
import type { PlanSlot } from './types';

const slot = (date: string, recipeId: string): PlanSlot => ({ date, recipeId, meal: 'dinner' });
const settings = { ...DEFAULT_SETTINGS, autoLoggedThrough: '2027-01-03' };
const plan = [slot('2027-01-03', 'old'), slot('2027-01-04', 'a'), slot('2027-01-05', 'b'), slot('2027-01-06', 'today')];

describe('auto-logging planned dinners', () => {
  it('logs only days after the watermark and before today', () => {
    expect(dueCooks(plan, [], settings, [], '2027-01-06')).toEqual([{ recipeId: 'a', date: '2027-01-04' }, { recipeId: 'b', date: '2027-01-05' }]);
  });
  it('skips nights out and dinners already logged', () => {
    const log = [{ id: '1', recipeId: 'b', date: '2027-01-05', ratings: {} }];
    expect(dueCooks(plan, log, settings, ['2027-01-04'], '2027-01-06')).toEqual([]);
  });
  it('does nothing when off or not yet started', () => {
    expect(dueCooks(plan, [], { ...settings, autoLog: false }, [], '2027-01-06')).toEqual([]);
    expect(dueCooks(plan, [], DEFAULT_SETTINGS, [], '2027-01-06')).toEqual([]);
  });
  it('never moves the watermark back', () => {
    expect(handledThrough(DEFAULT_SETTINGS, '2027-01-06')).toBe('2027-01-05');
    expect(handledThrough({ ...settings, autoLoggedThrough: '2027-01-09' }, '2027-01-06')).toBe('2027-01-09');
  });
});
