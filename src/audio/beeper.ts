import { beepIntervalMs, beepPitchHz } from '../systems/detector';

/** How long one beep lasts, in seconds. */
const BEEP_SECONDS = 0.05;
/** Loudness, 0–1. Square waves are harsh, so keep it low. */
const VOLUME = 0.08;

/**
 * The detector's beep, generated with the Web Audio API (no sound files).
 *
 * Web Audio works like a chain of guitar pedals: an OscillatorNode makes a
 * tone at a pitch, a GainNode turns its volume up and down, and the chain ends
 * at the speakers (`context.destination`). Each beep is a fresh oscillator
 * that plays for 50 ms and is thrown away.
 *
 * Call update() every frame with the signal strength. It decides when the next
 * beep is due: faster and higher as the signal grows, silent at 0.
 */
export class Beeper {
  private readonly context: AudioContext;
  private muted: boolean;
  /** Time of the last beep, in ms (performance time), or null when silent. */
  private lastBeepAt: number | null = null;

  constructor(context: AudioContext, muted: boolean) {
    this.context = context;
    this.muted = muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  update(strength: number, nowMs: number): void {
    if (strength <= 0) {
      // Out of range: forget the last beep, so the first beep on finding a
      // signal plays at once instead of waiting out an old interval.
      this.lastBeepAt = null;
      return;
    }
    // Measured from the last beep, so a stronger signal (shorter interval)
    // speeds up the very next beep instead of waiting for the old one.
    if (this.lastBeepAt !== null) {
      if (nowMs - this.lastBeepAt < beepIntervalMs(strength)) return;
    }
    this.lastBeepAt = nowMs;
    if (!this.muted) this.play(beepPitchHz(strength));
  }

  /** One beep at any pitch, e.g. a low clank when the shovel hits an item. */
  tone(frequencyHz: number): void {
    if (!this.muted) this.play(frequencyHz);
  }

  private play(frequencyHz: number): void {
    const ctx = this.context;
    if (ctx.state !== 'running') return; // not unlocked by a click/key yet
    const start = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    oscillator.type = 'square'; // the buzzy, retro-game tone
    oscillator.frequency.value = frequencyHz;
    const gain = ctx.createGain();
    // Fade in and out over a few ms: starting or stopping a wave at full
    // volume makes an audible click.
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(VOLUME, start + 0.005);
    gain.gain.linearRampToValueAtTime(0, start + BEEP_SECONDS);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + BEEP_SECONDS);
  }
}
