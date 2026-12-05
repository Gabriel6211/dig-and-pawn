import { describe, expect, it } from 'vitest';
import { beachZoom, computeViewport, integerZoom } from './scaling';

describe('computeViewport', () => {
  it('is exactly 480x270 at 4x on a fullscreen 1080p monitor', () => {
    expect(computeViewport(1920, 1080, 480, 270)).toEqual({
      zoom: 4,
      width: 480,
      height: 270,
      left: 0,
      top: 0,
    });
  });

  it('grows the game area to fill a browser tab instead of leaving borders', () => {
    // 1080p tab (~1920x950): only 3x fits the height, so show more world.
    expect(computeViewport(1920, 950, 480, 270)).toEqual({
      zoom: 3,
      width: 640,
      height: 317, // 316.67 rounded up
      left: 0,
      top: 0,
    });
  });

  it('never shrinks below the minimum area', () => {
    expect(computeViewport(300, 200, 480, 270)).toEqual({
      zoom: 1,
      width: 480,
      height: 270,
      left: -90, // centred: 180 px too wide
      top: -35,
    });
  });

  it('works in CSS pixels on Retina screens', () => {
    // 1440x800 CSS @2x: 5 physical px per game pixel -> zoom 2.5 CSS.
    expect(computeViewport(1440, 800, 480, 270, 2)).toEqual({
      zoom: 2.5,
      width: 576,
      height: 320,
      left: 0,
      top: 0,
    });
  });

  it('covers every window, with less than one game pixel hanging off', () => {
    for (const dpr of [1, 1.1, 1.25, 1.5, 1.8, 2, 3]) {
      for (let w = 960 * dpr; w < 960 * dpr + 60; w += 7) {
        for (let h = 540; h < 1700; h++) {
          // Physical sizes; browsers report CSS sizes in 1/64 px steps.
          const css = (n: number) => Math.floor((n / dpr) * 64) / 64;
          const sw = Math.round(w);
          const v = computeViewport(css(sw), css(h), 960, 540, dpr);
          const scale = Math.round(v.zoom * dpr);
          const [overX, overY] = [v.width * scale - sw, v.height * scale - h];
          if (
            Math.min(overX, overY) < 0 ||
            Math.max(overX, overY) >= scale ||
            v.left !== 0 ||
            v.top !== 0
          ) {
            expect.fail(`${sw}x${h} @${dpr}: ${JSON.stringify(v)}`);
          }
        }
      }
    }
  });
});

describe('integerZoom', () => {
  it('scales exactly 4x on a 1080p screen', () => {
    expect(integerZoom(1920, 1080, 480, 270)).toBe(4);
  });

  it('rounds down to the largest whole scale that fits', () => {
    // 1000x700 would allow 2.08x; we use 2x.
    expect(integerZoom(1000, 700, 480, 270)).toBe(2);
  });

  it('is limited by whichever side runs out first', () => {
    // Wide but short window: height only fits 1x.
    expect(integerZoom(3000, 400, 480, 270)).toBe(1);
  });

  it('never goes below 1 physical pixel per game pixel', () => {
    expect(integerZoom(200, 100, 480, 270)).toBe(1);
  });

  it('uses physical pixels on Retina screens (devicePixelRatio 2)', () => {
    // 1440x900 CSS = 2880x1800 physical -> 6x physical -> zoom 3 in CSS pixels.
    expect(integerZoom(1440, 900, 480, 270, 2)).toBe(3);
  });

  it('handles fractional Windows scaling (devicePixelRatio 1.25)', () => {
    // 1536x864 CSS = 1920x1080 physical -> 4x physical -> 3.2 CSS zoom.
    expect(integerZoom(1536, 864, 480, 270, 1.25)).toBeCloseTo(3.2);
  });

  it('treats a missing or invalid devicePixelRatio as 1', () => {
    expect(integerZoom(1920, 1080, 480, 270, 0)).toBe(4);
  });
});

describe('beachZoom (M1)', () => {
  /** The beach zoom for a window, through the same viewport the game uses. */
  const zoomFor = (width: number, height: number, dpr: number) =>
    beachZoom(computeViewport(width, height, 960, 540, dpr).zoom);

  it('doubles the beach on phones in landscape', () => {
    expect(zoomFor(734, 343, 3)).toBe(2); // iPhone 15, Safari
    expect(zoomFor(780, 310, 3)).toBe(2); // Galaxy S24, Chrome
    expect(zoomFor(892, 360, 2.625)).toBe(2); // Pixel, Chrome
  });

  it('leaves tablets and desktop unchanged', () => {
    expect(zoomFor(1180, 750, 2)).toBe(1); // iPad, landscape
    expect(zoomFor(1440, 778, 2)).toBe(1); // MacBook Air browser window
    expect(zoomFor(1920, 950, 1)).toBe(1); // 1080p browser tab
    expect(zoomFor(1366, 650, 1)).toBe(1); // small Windows laptop
    expect(zoomFor(700, 400, 2)).toBe(1); // tiny Retina window: 0.5
  });

  it('treats a missing zoom as 1', () => {
    expect(beachZoom(0)).toBe(1);
    expect(beachZoom(Number.NaN)).toBe(1);
  });
});
