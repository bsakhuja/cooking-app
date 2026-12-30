/**
 * Kitchen timer sound, generated with Web Audio so there is no file to load.
 * It can only ring while the app is open on screen: phones suspend web audio in the background.
 */
type Session = { type: string };

const REPEAT_MS = 1500;
const MAX_RINGS = 40; // about a minute, so a forgotten phone goes quiet

export function createAlarm(
  makeContext: () => AudioContext | undefined = () => (typeof AudioContext === 'undefined' ? undefined : new AudioContext()),
  session: () => Session | undefined = () => (globalThis.navigator as { audioSession?: Session } | undefined)?.audioSession,
) {
  let ctx: AudioContext | undefined;
  let loop: ReturnType<typeof setInterval> | undefined;

  /** Call from a tap: browsers only allow sound that a user gesture has unlocked. */
  function unlock() {
    ctx ??= makeContext();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
  }

  function beeps() {
    if (!ctx) return;
    unlock(); // iOS interrupts the context when the app is hidden
    for (const offset of [0, 0.25, 0.5]) {
      const at = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.5, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.2);
    }
  }

  function stop() {
    if (loop === undefined) return;
    clearInterval(loop);
    loop = undefined;
    const s = session();
    if (s) s.type = 'auto';
  }

  function start() {
    stop();
    // iOS Safari mutes web audio in silent mode unless the page says it is "playback".
    // Claim that only while ringing, because it also pauses the user's music.
    const s = session();
    if (s) s.type = 'playback';
    let rings = 1;
    beeps();
    loop = setInterval(() => {
      if (++rings > MAX_RINGS) stop();
      else beeps();
    }, REPEAT_MS);
  }

  function close() {
    stop();
    void ctx?.close().catch(() => {});
    ctx = undefined;
  }

  return { unlock, start, stop, close };
}
