import { describe, expect, it } from 'vitest';
import { AUTO_NOTE, historyEdit, dueCooks, handledThrough } from './autolog';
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

describe('history after a hand edit', () => {
  const auto = { id: '1', recipeId: 'a', date: '2026-12-28', ratings: {}, notes: AUTO_NOTE };
  const settings = DEFAULT_SETTINGS;

  it('drops the unrated entry the plan made and logs a dinner put on a past day', () => {
    const { drop, add } = historyEdit('2026-12-28', 'a', 'b', [auto], settings, '2026-12-30');
    expect(drop).toEqual([auto]);
    expect(add).toEqual({ recipeId: 'b', date: '2026-12-28' });
  });
  it('keeps a rated entry, and logs nothing for today or later', () => {
    expect(historyEdit('2026-12-28', 'a', undefined, [{ ...auto, ratings: { A: 4 } }], settings, '2026-12-30').drop).toEqual([]);
    expect(historyEdit('2026-12-30', undefined, 'b', [], settings, '2026-12-30').add).toBeUndefined();
    expect(historyEdit('2026-12-28', undefined, 'b', [], { ...settings, autoLog: false }, '2026-12-30').add).toBeUndefined();
  });
});
