import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createAlarm } from './alarm';

function fakeContext() {
  const started: number[] = [];
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    resume: vi.fn(async () => { ctx.state = 'running'; }),
    close: vi.fn(async () => {}),
    createOscillator: () => ({ frequency: { value: 0 }, connect: (g: unknown) => g, start: (at: number) => started.push(at), stop() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
  };
  return { ctx: ctx as unknown as AudioContext, raw: ctx, started };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test('rings repeatedly until stopped, claiming playback audio only while ringing', () => {
  const { ctx, raw, started } = fakeContext();
  const session = { type: 'auto' };
  const alarm = createAlarm(() => ctx, () => session);
  alarm.unlock();
  expect(raw.resume).toHaveBeenCalled();
  expect(session.type).toBe('auto');
  alarm.start();
  expect(session.type).toBe('playback');
  vi.advanceTimersByTime(3000);
  expect(started).toHaveLength(9);
  alarm.stop();
  expect(session.type).toBe('auto');
  vi.advanceTimersByTime(3000);
  expect(started).toHaveLength(9);
});

test('gives up after about a minute', () => {
  const { ctx, started } = fakeContext();
  const alarm = createAlarm(() => ctx, () => undefined);
  alarm.unlock();
  alarm.start();
  vi.advanceTimersByTime(120_000);
  expect(started).toHaveLength(40 * 3);
});

test('does nothing without Web Audio', () => {
  const alarm = createAlarm(() => undefined, () => undefined);
  alarm.unlock();
  alarm.start();
  alarm.close();
});
