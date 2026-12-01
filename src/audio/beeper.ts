import { beepIntervalMs, beepPitchHz } from '../systems/detector';
import type { DetectorVoice } from '../types/sounds';

/**
 * The detector's beep, generated with the Web Audio API (no sound files): its
 * pitch and speed follow the signal continuously, which a recorded sound
 * can't do.
 *
 * Web Audio works like a chain of guitar pedals: an OscillatorNode makes a
 * tone at a pitch, a GainNode turns its volume up and down, and the chain ends
 * at the speakers. Each beep is a fresh oscillator that plays for a few
 * milliseconds and is thrown away.
 *
 * Call update() every frame with the signal strength. It decides when the next
 * beep is due: faster and higher as the signal grows, silent at 0.
 *
 * The voice (wave shape, loudness, length, pitch) comes from the equipped
 * detector model (DETECTOR_VOICES in src/data/sounds.ts); `volume()` is the effects volume,
 * read on every beep so the Pause panel and M apply straight away.
 */
export class Beeper {
  private readonly context: AudioContext;
  private readonly destination: AudioNode;
  private readonly voice: DetectorVoice;
  private readonly volume: () => number;
  /** Time of the last beep, in ms (performance time), or null when silent. */
  private lastBeepAt: number | null = null;

  constructor(
    output: { context: AudioContext; destination: AudioNode },
    voice: DetectorVoice,
    volume: () => number,
  ) {
    this.context = output.context;
    this.destination = output.destination;
    this.voice = voice;
    this.volume = volume;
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
    this.play(beepPitchHz(strength) * this.voice.pitch);
  }

  private play(frequencyHz: number): void {
    const ctx = this.context;
    if (ctx.state !== 'running') return; // not unlocked by a click/key yet
    const peak = this.voice.volume * this.volume();
    if (peak <= 0) return;
    const start = ctx.currentTime;
    const end = start + this.voice.seconds;
    const oscillator = ctx.createOscillator();
    oscillator.type = this.voice.wave;
    oscillator.frequency.value = frequencyHz;
    const gain = ctx.createGain();
    // Fade in and out over a few ms: starting or stopping a wave at full
    // volume makes an audible click.
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.005);
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(gain).connect(this.destination);
    oscillator.start(start);
    oscillator.stop(end);
  }
}
