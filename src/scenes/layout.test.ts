import { describe, expect, it } from 'vitest';
import {
  artScale,
  COMPACT_HEIGHT,
  COMPACT_WIDTH,
  floorX,
  fontSize,
  isCompact,
  KEEPER_ROWS,
  MIN_HEIGHT,
  MIN_WIDTH,
  keeperTop,
  placeBeside,
  px,
  safeArea,
  sceneFit,
  screenFit,
  shopSpriteScale,
  uiScale,
} from './layout';
import { computeViewport } from '../systems/scaling';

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

describe('keeperTop', () => {
  it('stands under the HUD, the legs hidden by the counter', () => {
    for (let k = 1; k <= 4; k += 0.01) {
      const counterTop = px(182.4, k);
      const top = keeperTop(counterTop, k);
      expect(top).toBeGreaterThanOrEqual(px(84, k) - 1);
      expect(top + KEEPER_ROWS * shopSpriteScale(k)).toBeLessThanOrEqual(
        px(244.8, k),
      );
    }
  });
});

describe('phone layout (M4)', () => {
  /** The game area and zoom main.ts gives a window of w x h CSS px. */
  const device = (w: number, h: number, dpr: number) =>
    computeViewport(w, h, MIN_WIDTH, MIN_HEIGHT, dpr);
  const fitOf = (w: number, h: number, dpr: number) => {
    const v = device(w, h, dpr);
    return { v, fit: screenFit(v.width, v.height, v.zoom) };
  };

  it('switches under 500 CSS px tall', () => {
    expect(isCompact(1029, 1 / 3)).toBe(true); // 343 CSS px
    expect(isCompact(998, 0.5)).toBe(true); // 499
    expect(isCompact(1000, 0.5)).toBe(false); // 500
    expect(isCompact(778, 1)).toBe(false);
    expect(isCompact(1029, 0)).toBe(false);
  });

  it('gives a 734x343 phone laptop-sized buttons and text', () => {
    const { v, fit } = fitOf(734, 343, 3);
    expect(fit.compact).toBe(true);
    // A 24 px design button: about 37 CSS px (laptop: 35), not 15.
    expect(px(24, fit.k) * v.zoom).toBeGreaterThan(34);
    // Body text, 3x m5x7 at k 1 (fontSize 12): over 9 CSS px capitals.
    expect((fontSize(8, fit.k) / 8) * 7 * v.zoom).toBeGreaterThanOrEqual(9);
  });

  it('fits the phone box inside the screen on common phones', () => {
    const phones: [number, number, number][] = [
      [734, 343, 3], // iPhone, Safari bars showing
      [667, 375, 2], // iPhone SE
      [844, 390, 3], // iPhone 12-15
      [932, 430, 3], // Pro Max
      [800, 360, 2.625], // Android
    ];
    for (const [w, h, dpr] of phones) {
      const { v, fit } = fitOf(w, h, dpr);
      expect(fit.compact).toBe(true);
      expect(fit.safe.x).toBeGreaterThanOrEqual(0);
      expect(fit.safe.y).toBeGreaterThanOrEqual(0);
      expect(fit.safe.x + fit.safe.width).toBeLessThanOrEqual(v.width);
      expect(fit.safe.y + fit.safe.height).toBeLessThanOrEqual(v.height);
      // Both sides are filled as much as they can be.
      expect(
        fit.safe.width >= px(COMPACT_WIDTH, fit.k) - 1 &&
          fit.safe.height >= px(COMPACT_HEIGHT, fit.k) - 1,
      ).toBe(true);
    }
  });

  it('leaves desktops and tablets exactly as before', () => {
    const screens: [number, number, number][] = [
      [1440, 778, 2], // the owner's laptop window
      [1920, 1080, 1],
      [1366, 643, 1],
      [1133, 744, 2], // iPad mini, landscape
      [1180, 820, 2], // iPad Air
    ];
    for (const [w, h, dpr] of screens) {
      const { v, fit } = fitOf(w, h, dpr);
      const k = uiScale(v.width, v.height);
      expect(fit).toEqual({
        compact: false,
        k,
        safe: safeArea(v.width, v.height, k),
      });
    }
  });

  it("reads a scene's size and zoom", () => {
    const scale = { width: 2202, height: 1029, zoom: 1 / 3 };
    expect(sceneFit({ scale })).toEqual(screenFit(2202, 1029, 1 / 3));
  });
});
