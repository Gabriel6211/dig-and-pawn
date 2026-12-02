import { describe, expect, it } from 'vitest';
import { artScale, floorX, fontSize, px, safeArea, uiScale } from './layout';

describe('uiScale', () => {
  it('is 1 at the design size and never below', () => {
    expect(uiScale(960, 540)).toBe(1);
    expect(uiScale(800, 400)).toBe(1);
  });

  it('is limited by the tighter side', () => {
    expect(uiScale(1440, 778)).toBeCloseTo(778 / 540);
    expect(uiScale(1920, 600)).toBeCloseTo(600 / 540);
  });
});

describe('px', () => {
  it('scales and rounds to whole pixels', () => {
    expect(px(56, 1)).toBe(56);
    expect(px(56, 1.44)).toBe(81);
  });
});

describe('fontSize', () => {
  it('grows text in whole steps only', () => {
    expect(fontSize(8, 1)).toBe(8); // 2x font pixels
    expect(fontSize(8, 1.2)).toBe(8);
    expect(fontSize(8, 1.44)).toBe(12); // 3x
    expect(fontSize(8, 2)).toBe(16); // 4x
    expect(fontSize(16, 1.44)).toBe(24); // headings keep twice the size
  });
});

describe('safeArea', () => {
  it('centres the scaled design box', () => {
    expect(safeArea(1440, 778)).toEqual({
      x: 240,
      y: 119,
      width: 960,
      height: 540,
    });
    const k = uiScale(1440, 778);
    const box = safeArea(1440, 778, k);
    expect(box.height).toBe(778);
    expect(box.x).toBe(Math.floor((1440 - box.width) / 2));
  });
});

describe('artScale and floorX (A6 shop floor)', () => {
  it('draws art at whole-number scales', () => {
    expect([1, 1.33, 1.5, 2, 2.6].map(artScale)).toEqual([1, 1, 2, 2, 3]);
  });

  it('follows px() when the art keeps up with the layout', () => {
    for (const k of [1, 1.6, 2]) {
      for (const x of [16, 496, 896]) {
        expect(Math.abs(floorX(x, k) - px(x, k))).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps the art spacing, centred, when the art is smaller (k 1.33)', () => {
    const k = 1.33;
    expect(floorX(480, k)).toBe(px(480, k));
    expect(floorX(624, k) - floorX(496, k)).toBe(128);
  });
});
