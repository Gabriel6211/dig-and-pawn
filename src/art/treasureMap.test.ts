import { describe, expect, it } from 'vitest';
import { MAP_ART, treasureMapRects } from './treasureMap';

const PAPER = 0xead6a6;
const GLOW = 0xf7d27a;

describe("Grandpa's map art (P9)", () => {
  it('draws paper only for the pieces found', () => {
    const papers = (found: boolean[]) =>
      treasureMapRects({ found }).filter((r) => r[4] === PAPER).length;
    expect(papers([true, false, false, false])).toBe(1);
    expect(papers([true, true, true, true])).toBe(4);
  });

  it('outlines a just-found piece in gold', () => {
    const rects = treasureMapRects({
      found: [true, true, false, false],
      glow: [1],
    });
    expect(rects.filter((r) => r[4] === GLOW)).toHaveLength(1);
  });

  it('stays inside its art size', () => {
    for (const [x, y, w, h] of treasureMapRects({
      found: [true, true, true, true],
    })) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(MAP_ART.width);
      expect(y + h).toBeLessThanOrEqual(MAP_ART.height);
    }
  });
});
