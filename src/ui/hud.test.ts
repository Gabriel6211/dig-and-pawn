import { describe, expect, it } from 'vitest';
import { MIN_HEIGHT, MIN_WIDTH } from '../scenes/layout';
import { computeViewport } from '../systems/scaling';
import {
  HUD_BAND_HEIGHT,
  HUD_BOTTOM_HEIGHT,
  HUD_CENTRE_Y,
  HUD_GAP,
  HUD_MARGIN,
  HUD_TEXT_SCALE,
  hudBand,
} from './hud';

/** The band for a window of w x h CSS px, as main.ts would size the game. */
const bandFor = (w: number, h: number, dpr: number) => {
  const v = computeViewport(w, h, MIN_WIDTH, MIN_HEIGHT, dpr);
  return { v, band: hudBand(v.width, v.height, v.zoom) };
};

describe('hudBand (M4)', () => {
  it('keeps the desktop band exactly as it was', () => {
    for (const [w, h, dpr] of [
      [1440, 778, 2],
      [1920, 1080, 1],
      [1133, 744, 2],
    ]) {
      const { band } = bandFor(w, h, dpr);
      expect(band).toMatchObject({
        compact: false,
        height: HUD_BAND_HEIGHT,
        centreY: HUD_CENTRE_Y,
        margin: HUD_MARGIN,
        gap: HUD_GAP,
        textScale: HUD_TEXT_SCALE,
        labelScale: HUD_TEXT_SCALE,
        bottom: HUD_BOTTOM_HEIGHT,
      });
      expect(band.box).toBeLessThanOrEqual(HUD_BAND_HEIGHT - 12);
    }
  });

  it('makes the band easy to tap and read on phones', () => {
    for (const [w, h, dpr] of [
      [734, 343, 3],
      [667, 375, 2],
      [932, 430, 3],
    ]) {
      const { v, band } = bandFor(w, h, dpr);
      const css = (n: number) => n * v.zoom;
      expect(band.compact).toBe(true);
      // Buttons get the whole band as their tap area (fillBandHeight).
      expect(css(band.height)).toBeGreaterThanOrEqual(40);
      // The box and its outline fit inside the band.
      expect(band.box + 2 * band.line).toBeLessThanOrEqual(band.height);
      // Numbers: m5x7 capitals are 7 font pixels.
      expect(css(7 * band.textScale)).toBeGreaterThanOrEqual(12);
      expect(css(7 * band.labelScale)).toBeGreaterThanOrEqual(9);
    }
  });
});
