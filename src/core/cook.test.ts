import { describe, expect, it } from 'vitest';
import { findTimers, scaleQuantity } from './cook.js';

describe('scaleQuantity', () => {
  it('scales whole, fraction, mixed, unicode and ranges', () => {
    expect(scaleQuantity('2 cups', 2)).toBe('4 cups');
    expect(scaleQuantity('1/2 tsp', 2)).toBe('1 tsp');
    expect(scaleQuantity('1 1/2 cups', 2)).toBe('3 cups');
    expect(scaleQuantity('1½ lb', 0.5)).toBe('¾ lb');
    expect(scaleQuantity('2-3 cloves', 2)).toBe('4-6 cloves');
  });
  it('leaves non-numeric text alone', () => {
    expect(scaleQuantity('a pinch', 2)).toBe('a pinch');
    expect(scaleQuantity(undefined, 2)).toBeUndefined();
  });
});

describe('findTimers', () => {
  it('finds minutes, hours and ranges', () => {
    expect(findTimers('Simmer 20 to 25 minutes, then rest 1 hour.').map((t) => t.seconds)).toEqual([1200, 3600]);
    expect(findTimers('Heat oven to 400 degrees.')).toEqual([]);
  });
});
