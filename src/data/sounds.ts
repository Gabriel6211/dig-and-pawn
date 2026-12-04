/**
 * Every sound in the game (A8), as data.
 *
 * Effects are made by jsfxr from the settings below (see src/audio/synth.ts
 * and the SoundLayer type for what each field does). They're our own sounds,
 * so CREDITS.md only credits the jsfxr tool. To try changes, edit a number
 * and play the preview, or design a sound at https://sfxr.me and copy its
 * values across.
 *
 * Music is real files in public/assets/audio/music, listed in CREDITS.md
 * with their licences.
 */
import { STARTING_DETECTOR_ID } from './detectors';
import type { Rarity } from '../types/items';
import type {
  DetectorVoice,
  MusicTrack,
  SoundDef,
  SoundLayer,
} from '../types/sounds';

// Note pitches in Hz, so jingles read like music.
const G5 = 784;
const B5 = 988;
const C6 = 1047;
const E6 = 1319;
const G6 = 1568;
const C7 = 2093;

/** Short square-wave notes, one after another: a little jingle. */
function notes(
  pitches: number[],
  step: number,
  last: Partial<SoundLayer> = {},
): SoundLayer[] {
  return pitches.map((hz, i) => ({
    at: i * step,
    wave: 'square' as const,
    hz,
    sustain: 0.03,
    decay: 0.08,
    duty: 0.2,
    lowPass: 0.8,
    ...(i === pitches.length - 1 ? last : {}),
  }));
}

export const SOUNDS = {
  /** Any button. Short and quiet: it plays a lot. */
  uiClick: {
    volume: 0.3,
    layers: [
      { wave: 'square', hz: 1400, sustain: 0.008, decay: 0.03, highPass: 0.1 },
    ],
  },
  /** Dig: a hit in the zone. A shovel "chk" into sand plus a bright tick. */
  digHit: {
    // Loud and long enough to hear over the location music (playtest: the
    // first version, 0.55 and ~0.1 s, was lost under it).
    volume: 1,
    layers: [
      {
        wave: 'noise',
        hz: 1200,
        sustain: 0.03,
        decay: 0.14,
        punch: 0.4,
        slide: -0.25,
        lowPass: 0.7,
      },
      { wave: 'square', hz: 880, sustain: 0.03, decay: 0.1, volume: 0.6 },
    ],
  },
  /** Dig: a press outside the zone. A dull clank, the shovel hitting rock. */
  digMiss: {
    volume: 0.65,
    layers: [
      {
        wave: 'square',
        hz: 150,
        sustain: 0.03,
        decay: 0.18,
        punch: 0.5,
        slide: -0.15,
        lowPass: 0.5,
      },
      { wave: 'noise', hz: 500, sustain: 0.01, decay: 0.1, volume: 0.6 },
    ],
  },
  /** The third miss: the item cracks and is lost. A crunch and a falling groan. */
  itemBreak: {
    volume: 0.7,
    layers: [
      {
        wave: 'noise',
        hz: 700,
        sustain: 0.06,
        decay: 0.35,
        punch: 0.6,
        slide: -0.2,
      },
      {
        at: 0.05,
        wave: 'saw',
        hz: 330,
        sustain: 0.05,
        decay: 0.3,
        slide: -0.35,
        lowPass: 0.6,
        volume: 0.6,
      },
    ],
  },
  // Item reveal: one more note per rarity, so you can hear how good it is.
  revealCommon: { volume: 0.4, layers: notes([G5], 0) },
  revealUncommon: { volume: 0.45, layers: notes([C6, E6], 0.07) },
  revealRare: {
    volume: 0.5,
    layers: notes([C6, E6, G6], 0.07, { sustain: 0.05, decay: 0.2 }),
  },
  revealEpic: {
    volume: 0.55,
    layers: notes([C6, E6, G6, C7], 0.065, {
      sustain: 0.08,
      decay: 0.3,
      vibrato: { depth: 0.15, speed: 0.5 },
    }),
  },
  /** Legendary: a fanfare. Ta-ta-ta, then a held chord. */
  revealLegendary: {
    volume: 0.65,
    layers: [
      ...notes([G5, G5, G5], 0.11),
      ...[C6, E6, G6].map((hz): SoundLayer => ({
        at: 0.33,
        wave: 'square',
        hz,
        sustain: 0.45,
        decay: 0.5,
        duty: 0.2,
        lowPass: 0.8,
        vibrato: { depth: 0.1, speed: 0.45 },
        volume: 0.5,
      })),
      {
        at: 0.33,
        wave: 'saw',
        hz: C6 / 2,
        sustain: 0.45,
        decay: 0.5,
        lowPass: 0.5,
        volume: 0.4,
      },
    ],
  },
  /**
   * Dig pressure (DIGTIER): a heartbeat, "lub-dub". Pitched above 100 Hz so
   * laptop speakers can play it; the noise gives it a thump.
   */
  heartbeat: {
    volume: 0.8,
    layers: [
      {
        wave: 'sine',
        hz: 150,
        sustain: 0.03,
        decay: 0.12,
        punch: 0.6,
        slide: -0.3,
      },
      {
        wave: 'noise',
        hz: 300,
        sustain: 0.01,
        decay: 0.06,
        lowPass: 0.25,
        volume: 0.5,
      },
      {
        at: 0.17,
        wave: 'sine',
        hz: 125,
        sustain: 0.03,
        decay: 0.14,
        punch: 0.5,
        slide: -0.3,
        volume: 0.75,
      },
    ],
  },
  /** A rare or epic dig opens: a low swell that rises, like holding your breath. */
  digTension: {
    volume: 0.5,
    layers: [
      {
        wave: 'saw',
        hz: 110,
        attack: 0.15,
        sustain: 0.2,
        decay: 0.3,
        slide: 0.08,
        lowPass: 0.35,
      },
      {
        wave: 'sine',
        hz: 220,
        attack: 0.2,
        sustain: 0.15,
        decay: 0.3,
        slide: 0.08,
        volume: 0.6,
      },
    ],
  },
  /** A legendary dig opens: the ground rumbles under a deep, rising drone. */
  digRumble: {
    volume: 0.75,
    layers: [
      {
        wave: 'noise',
        hz: 120,
        sustain: 0.35,
        decay: 0.45,
        punch: 0.4,
        lowPass: 0.2,
      },
      {
        wave: 'saw',
        hz: 82,
        attack: 0.1,
        sustain: 0.35,
        decay: 0.45,
        slide: 0.06,
        lowPass: 0.3,
        volume: 0.7,
      },
      {
        at: 0.2,
        wave: 'square',
        hz: 165,
        attack: 0.15,
        sustain: 0.25,
        decay: 0.4,
        duty: 0.4,
        slide: 0.08,
        lowPass: 0.4,
        volume: 0.4,
      },
    ],
  },
  /** A sale (customer or dealer): the drawer clack, then the bell. */
  cashRegister: {
    volume: 0.45,
    layers: [
      { wave: 'noise', hz: 2500, sustain: 0.01, decay: 0.05, volume: 0.5 },
      {
        at: 0.04,
        wave: 'square',
        hz: G6,
        sustain: 0.03,
        decay: 0.05,
        duty: 0.2,
      },
      {
        at: 0.1,
        wave: 'square',
        hz: C7,
        sustain: 0.06,
        decay: 0.35,
        punch: 0.3,
        duty: 0.2,
      },
    ],
  },
  /** A tip (E7): a bright two-note coin "ding-ding", lighter than the register. */
  tipCoin: {
    volume: 0.35,
    layers: notes([B5, E6], 0.07, { sustain: 0.06, decay: 0.3 }),
  },
  /** "Way too pricey!": an annoyed "hmph-hmm". Haggling (E4) will reuse it. */
  customerAngry: {
    volume: 0.6,
    layers: [
      {
        wave: 'saw',
        hz: 150,
        attack: 0.02,
        sustain: 0.1,
        decay: 0.12,
        slide: -0.1,
        vibrato: { depth: 0.4, speed: 0.5 },
        lowPass: 0.35,
      },
      {
        at: 0.22,
        wave: 'saw',
        hz: 120,
        attack: 0.02,
        sustain: 0.08,
        decay: 0.2,
        slide: -0.1,
        vibrato: { depth: 0.4, speed: 0.5 },
        lowPass: 0.35,
      },
    ],
  },
  /** An upgrade bought: a rising power-up sweep. */
  upgradeBought: {
    volume: 0.5,
    layers: [
      {
        wave: 'square',
        hz: 300,
        sustain: 0.12,
        decay: 0.15,
        slide: 0.2,
        duty: 0.3,
        lowPass: 0.8,
      },
      {
        at: 0.12,
        wave: 'square',
        hz: 600,
        sustain: 0.12,
        decay: 0.25,
        slide: 0.2,
        duty: 0.3,
        lowPass: 0.8,
      },
    ],
  },
} satisfies Record<string, SoundDef>;

export type SfxKey = keyof typeof SOUNDS;

/** Played as a dig opens, by the buried item's rarity (DIGTIER); null = none. */
export const DIG_OPEN_SOUNDS: Record<Rarity, SfxKey | null> = {
  common: null,
  uncommon: null,
  rare: 'digTension',
  epic: 'digTension',
  legendary: 'digRumble',
};

/** The jingle when a dig finds an item, by its rarity. */
export const REVEAL_SOUNDS: Record<Rarity, SfxKey> = {
  common: 'revealCommon',
  uncommon: 'revealUncommon',
  rare: 'revealRare',
  epic: 'revealEpic',
  legendary: 'revealLegendary',
};

/**
 * Each detector model's beep voice (P2), by DetectorDef id. Pitch and speed
 * still follow the signal (systems/detector.ts); the voice is the tone colour,
 * and `pitch` shifts the whole range. A better detector sounds smoother:
 * buzzy square, bright saw, soft triangle, clean sine. The Deep Probe is also
 * pitched lower, like a big low-frequency coil.
 *
 * Volumes are set so every voice is about as loud as the location music
 * (softer waves need a higher number to sound as loud), and each beep is
 * 80 ms: shorter beeps were lost under the music in playtesting. The fastest
 * beeps come every 100 ms, so they never overlap.
 */
export const DETECTOR_VOICES: Record<string, DetectorVoice> = {
  rusty: { wave: 'square', volume: 0.2, seconds: 0.08, pitch: 1 },
  wide: { wave: 'sawtooth', volume: 0.3, seconds: 0.08, pitch: 1.15 },
  deep: { wave: 'triangle', volume: 0.4, seconds: 0.08, pitch: 0.7 },
  pro: { wave: 'sine', volume: 0.28, seconds: 0.08, pitch: 1 },
};

/** A detector's voice; an unknown id gets the starter's. */
export function detectorVoice(detectorId: string): DetectorVoice {
  return DETECTOR_VOICES[detectorId] ?? DETECTOR_VOICES[STARTING_DETECTOR_ID];
}

const MUSIC_DIR = 'assets/audio/music';

export const MUSIC = {
  shop: {
    title: 'Stage Select (Juhani Junkala, CC0)',
    files: [`${MUSIC_DIR}/shop.ogg`, `${MUSIC_DIR}/shop.mp3`],
    volume: 0.6,
  },
  beach: {
    title: 'Stage 1 (Juhani Junkala, CC0)',
    files: [`${MUSIC_DIR}/beach.ogg`, `${MUSIC_DIR}/beach.mp3`],
    // Quieter than the shop theme: during a run you listen for the beep.
    volume: 0.45,
  },
} satisfies Record<string, MusicTrack>;

export type MusicKey = keyof typeof MUSIC;

/** The shop, upgrades and location screens all play the shop theme. */
export const SHOP_MUSIC: MusicKey = 'shop';

/**
 * Each location's run theme, by location id. A test checks every location has one.
 * The P4 locations reuse the beach theme until they get their own.
 */
export const LOCATION_MUSIC: Record<string, MusicKey> = {
  beach: 'beach',
  battlefield: 'beach',
  ruins: 'beach',
};
