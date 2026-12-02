import { describe, expect, it } from 'vitest';
import { MISSES_TO_BREAK } from '../systems/dig';
import { CRACKS, MYSTERY_MAP } from './digArt';
import { CLEAR, PALETTE } from './palette';

describe('dig art', () => {
  it('draws the "?" as a rectangle in palette colours', () => {
    for (const row of MYSTERY_MAP) {
      expect(row).toHaveLength(MYSTERY_MAP[0].length);
      for (const p of row) expect(p === CLEAR || p in PALETTE).toBe(true);
    }
  });

  it('has a crack for every miss that does not break the item', () => {
    expect(CRACKS).toHaveLength(MISSES_TO_BREAK - 1);
  });

  it('keeps the cracks inside the 24x24 icon, with room for their shadow', () => {
    for (const crack of CRACKS) {
      for (const [x, y] of crack) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(23);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(24);
      }
    }
  });
});
