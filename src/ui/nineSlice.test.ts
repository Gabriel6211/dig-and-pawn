import { describe, expect, it } from 'vitest';
import { sliceRects } from './nineSlice';

describe('sliceRects', () => {
  // A 7x7 frame with 3 px corners: the middle is 1 px.
  const slices = sliceRects(0, 0, 7, 7, 3, 40, 20);

  it('keeps the corners at their own size', () => {
    const corners = [slices[0], slices[2], slices[6], slices[8]];
    for (const c of corners) {
      expect([c.sw, c.sh, c.dw, c.dh]).toEqual([3, 3, 3, 3]);
    }
    expect([slices[8].dx, slices[8].dy]).toEqual([37, 17]);
    expect([slices[8].sx, slices[8].sy]).toEqual([4, 4]);
  });

  it('stretches the middle to fill the rest', () => {
    const middle = slices[4];
    expect(middle).toMatchObject({ sx: 3, sy: 3, sw: 1, sh: 1 });
    expect(middle).toMatchObject({ dx: 3, dy: 3, dw: 34, dh: 14 });
  });

  it('covers the whole box with no gaps or overlaps', () => {
    const area = slices.reduce((sum, s) => sum + s.dw * s.dh, 0);
    expect(area).toBe(40 * 20);
  });

  it('reads from the right frame of a sprite sheet', () => {
    // Third 7x7 frame of a horizontal strip starts at x = 14.
    const third = sliceRects(14, 0, 7, 7, 3, 20, 20);
    expect(third[0].sx).toBe(14);
    expect(third[2].sx).toBe(18);
  });

  it('trims the corners of boxes smaller than two corners', () => {
    const tiny = sliceRects(0, 0, 7, 7, 3, 4, 4);
    expect(tiny[4].dw).toBe(0);
    expect(tiny[4].dh).toBe(0);
    // Each corner keeps its outer 2x2 pixels, and the box stays 4x4.
    expect(tiny[8]).toMatchObject({ sx: 5, sy: 5, sw: 2, dx: 2, dw: 2 });
    expect(tiny.reduce((sum, s) => sum + s.dw * s.dh, 0)).toBe(16);
  });

  it('draws every art pixel `scale` game pixels big', () => {
    const big = sliceRects(0, 0, 7, 7, 3, 40, 20, 2);
    expect(big[0]).toMatchObject({ sw: 3, sh: 3, dw: 6, dh: 6 });
    expect([big[8].dx, big[8].dy]).toEqual([34, 14]);
    expect(big[4]).toMatchObject({ dw: 28, dh: 8 });
    expect(big.reduce((sum, s) => sum + s.dw * s.dh, 0)).toBe(40 * 20);
  });
});
