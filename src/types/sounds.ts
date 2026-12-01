/**
 * Sound data shapes (A8). The sounds themselves live in src/data/sounds.ts.
 */

/** jsfxr's four wave shapes: buzzy, bright, soft, and hiss/crunch. */
export type Wave = 'square' | 'saw' | 'sine' | 'noise';

/**
 * One note or noise burst, made with jsfxr. Times are in seconds. A sound
 * effect stacks several layers, each starting `at` seconds in, so a jingle is
 * a few notes and a crunch is noise plus a falling tone.
 *
 * Envelope ("ADSR" without the R): the volume rises over `attack`, holds for
 * `sustain`, then fades out over `decay`.
 */
export interface SoundLayer {
  /** Start time within the sound, in seconds. Default 0. */
  at?: number;
  wave: Wave;
  /** Starting pitch in Hz (for noise: how "high" the hiss sounds). */
  hz: number;
  attack?: number;
  sustain: number;
  decay: number;
  /** 0–1: an extra kick of volume at the start of the sustain. */
  punch?: number;
  /** -1–1: pitch slides down (negative) or up (positive). Small values go far. */
  slide?: number;
  /** Pitch wobble: depth and speed, each 0–1. */
  vibrato?: { depth: number; speed: number };
  /** 0–1, square wave only: 0 is a plain square, higher is thinner and buzzier. */
  duty?: number;
  /** 0–1 cutoff: lower is more muffled. Default 1 (off). */
  lowPass?: number;
  /** 0–1 cutoff: higher removes more bass. Default 0 (off). */
  highPass?: number;
  /** 0–1: this layer's share of the mix. Default 1. */
  volume?: number;
}

export interface SoundDef {
  /** 0–1: the sound's loudness compared to the other effects. */
  volume: number;
  layers: SoundLayer[];
}

/** One detector beep voice: the oscillator's wave shape and loudness. */
export interface DetectorVoice {
  /** Web Audio oscillator type. */
  wave: OscillatorType;
  /** 0–1 at full effects volume. Square waves sound louder, so they get less. */
  volume: number;
  /** How long one beep lasts, in seconds. */
  seconds: number;
  /** Multiplies the signal's pitch (1 = 300–1200 Hz), so models sound different. */
  pitch: number;
}

/** A looping music track: an .ogg (loops cleanly) plus an .mp3 fallback. */
export interface MusicTrack {
  /** Paths under public/, in the order the browser should try them. */
  files: string[];
  /** 0–1: evens out tracks mastered at different loudness. */
  volume: number;
  /** For CREDITS.md and the console. */
  title: string;
}
