import { describe, expect, it } from 'vitest';
import {
  foamReach,
  reflectionSway,
  seaGlint,
  twinkle,
  wrapCloud,
} from './duskMotion';
import type { ArtRect } from './duskBeachData';

const times = Array.from({ length: 400 }, (_, i) => i * 66);

describe('dusk beach motion', () => {
  it('keeps clouds in place at first, then brings them back on the left', () => {
    expect(wrapCloud(60, 150, 960)).toBe(60);
    expect(wrapCloud(959, 150, 960)).toBe(959);
    expect(wrapCloud(960, 150, 960)).toBe(-150);
  });

  it('blinks stars off and on, and only shrinks crosses', () => {
    const star: ArtRect = [328, 24, 4, 4, 's'];
    const seen = times.map((t) => twinkle(star, t));
    expect(seen).toContain(null);
    expect(seen).toContainEqual(star);
    const across: ArtRect = [792, 396, 20, 4, 'y'];
    for (const t of times) {
      const arm = twinkle(across, t);
      expect(arm && arm[0] + arm[2] / 2).toBe(802);
      expect(arm?.[3]).toBe(4);
    }
  });

  it('shrinks both arms of a cross at the same moment', () => {
    for (const t of times) {
      const across = twinkle([92, 64, 12, 4, 's'], t);
      const down = twinkle([96, 60, 4, 12, 's'], t);
      expect(across?.[2]).toBe(down?.[3]);
    }
  });

  it('moves the sea in whole blocks and keeps the foam on the wet sand', () => {
    for (const t of times) {
      const glint = seaGlint([180, 316, 12, 4, 'r'], t);
      if (glint) expect(Math.abs(glint[0] - 180) % 4).toBe(0);
      expect(Math.abs(reflectionSway(300, t)) <= 4).toBe(true);
      for (let column = 0; column < 60; column++) {
        expect([0, 4, 8]).toContain(foamReach(column, t));
      }
    }
  });

  it('joins up the foam where the art repeats', () => {
    for (const t of times) expect(foamReach(60, t)).toBe(foamReach(0, t));
  });
});
