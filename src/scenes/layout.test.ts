import { describe, expect, it } from 'vitest';
import {
  artScale,
  floorX,
  fontSize,
  keeperPlacement,
  placeBeside,
  px,
  safeArea,
  shopSpriteScale,
  uiScale,
} from './layout';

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

describe('placeBeside', () => {
  // A 960x540 screen with HUD bands: boxes stay within 72..492 high.
  const area = { left: 8, top: 72, right: 952, bottom: 492 };
  const player = (x: number, feet: number) => ({
    left: x - 32,
    top: feet - 132,
    right: x + 32,
    bottom: feet,
  });
  const overlaps = (
    box: { x: number; y: number },
    size: number,
    p: ReturnType<typeof player>,
  ) =>
    box.x < p.right &&
    box.x + size > p.left &&
    box.y < p.bottom &&
    box.y + size > p.top;

  it('goes to the right of the player, level with his middle', () => {
    const p = player(480, 336);
    const box = placeBeside(148, 148, p, area, 12);
    expect(box.x).toBe(p.right + 12);
    expect(box.y + 74).toBe(270);
  });

  it('goes to the left when he stands near the right edge', () => {
    const p = player(860, 336);
    const box = placeBeside(148, 148, p, area, 12);
    expect(box.x + 148).toBe(p.left - 12);
    expect(overlaps(box, 148, p)).toBe(false);
  });

  it('stays between the HUD bands when he stands low on the screen', () => {
    const p = player(480, 480);
    const box = placeBeside(148, 148, p, area, 12);
    expect(box.y + 148).toBeLessThanOrEqual(492);
    expect(overlaps(box, 148, p)).toBe(false);
  });

  it('goes above or below when neither side has room', () => {
    const narrow = { left: 300, top: 72, right: 660, bottom: 492 };
    const p = player(480, 300);
    const box = placeBeside(148, 148, p, narrow, 12);
    expect(box.y).toBe(312);
    expect(box.x).toBe(406);
    expect(overlaps(box, 148, p)).toBe(false);
  });
});

describe('keeperPlacement', () => {
  it('cuts the keeper off inside the counter at every UI scale', () => {
    for (let k = 1; k <= 4; k += 0.01) {
      const scale = shopSpriteScale(k);
      const counterTop = px(182.4, k);
      const counterBottom = px(244.8, k);
      const { top, rows } = keeperPlacement(counterTop, counterBottom, scale);
      const end = top + rows * scale;
      expect(end).toBeGreaterThan(counterTop);
      expect(end).toBeLessThanOrEqual(counterBottom);
      // Head and shoulders show, and he stays under the HUD plaque.
      expect((counterTop - top) / scale).toBe(36);
      expect(top + 10 * scale).toBeGreaterThan(px(84, k));
    }
  });
});
