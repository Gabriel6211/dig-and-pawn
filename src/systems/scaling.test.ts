import { describe, expect, it } from 'vitest';
import { integerZoom } from './scaling';

describe('integerZoom', () => {
  it('scales exactly 4x on a 1080p screen', () => {
    expect(integerZoom(1920, 1080, 480, 270)).toBe(4);
  });

  it('rounds down to the largest whole scale that fits', () => {
    // 1000x700 would allow 2.08x; we use 2x and leave a border.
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
