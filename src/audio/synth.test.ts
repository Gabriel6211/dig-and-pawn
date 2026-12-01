import { describe, expect, it } from 'vitest';
import { LOCATIONS } from '../data/locations';
import { DETECTORS, STARTING_DETECTOR_ID } from '../data/detectors';
import {
  DETECTOR_VOICES,
  detectorVoice,
  LOCATION_MUSIC,
  MUSIC,
  REVEAL_SOUNDS,
  SOUNDS,
} from '../data/sounds';
import { RARITIES } from '../types/items';
import { renderSound, SAMPLE_RATE, sfxrFrequency, sfxrTime } from './synth';

const seconds = (samples: Float32Array) => samples.length / SAMPLE_RATE;
const peak = (samples: Float32Array) =>
  samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);

describe('jsfxr unit conversions', () => {
  it('matches jsfxr: 440 Hz is about 0.3517', () => {
    expect(sfxrFrequency(440)).toBeCloseTo(0.3517, 3);
  });

  it('matches jsfxr: a 1 second envelope is about 0.664', () => {
    expect(sfxrTime(1)).toBeCloseTo(0.6641, 3);
  });
});

describe('sound effects', () => {
  const rendered = Object.entries(SOUNDS).map(
    ([key, def]) => [key, def, renderSound(def)] as const,
  );

  it.each(rendered)('%s renders to a short, audible clip', (_, def, out) => {
    expect(out.length).toBeGreaterThan(0);
    expect(seconds(out)).toBeLessThan(2);
    expect(out.every(Number.isFinite)).toBe(true);
    // Scaled so the loudest sample is 0.9 × the sound's volume.
    expect(peak(out)).toBeCloseTo(0.9 * def.volume, 5);
  });

  it('the legendary fanfare is the longest reveal', () => {
    const length = (key: keyof typeof SOUNDS) =>
      renderSound(SOUNDS[key]).length;
    for (const rarity of RARITIES) {
      if (rarity === 'legendary') continue;
      expect(length('revealLegendary')).toBeGreaterThan(
        length(REVEAL_SOUNDS[rarity]),
      );
    }
  });

  it('every rarity has its own reveal sound', () => {
    const keys = RARITIES.map((rarity) => REVEAL_SOUNDS[rarity]);
    expect(new Set(keys).size).toBe(RARITIES.length);
  });
});

describe('detector voices', () => {
  it('every detector model has its own voice', () => {
    for (const model of DETECTORS) {
      expect(DETECTOR_VOICES[model.id]).toBeDefined();
    }
    const sounds = new Set(
      DETECTORS.map(
        (m) => `${detectorVoice(m.id).wave}@${detectorVoice(m.id).pitch}`,
      ),
    );
    expect(sounds.size).toBe(DETECTORS.length);
  });

  it('an unknown detector uses the starter voice', () => {
    expect(detectorVoice('nope')).toBe(DETECTOR_VOICES[STARTING_DETECTOR_ID]);
  });
});

describe('music', () => {
  it.each(LOCATIONS.map((l) => [l.id]))('location %s has a theme', (id) => {
    expect(MUSIC[LOCATION_MUSIC[id]]).toBeDefined();
  });

  it('every track has an .ogg first (loops cleanly) and an .mp3 fallback', () => {
    for (const track of Object.values(MUSIC)) {
      expect(track.files[0]).toMatch(/\.ogg$/);
      expect(track.files[1]).toMatch(/\.mp3$/);
    }
  });
});
