import { describe, expect, it } from 'vitest';
import { RING_RX, RING_RY, ringAlpha, ringPixels } from './signalRingShape';

describe('ringPixels', () => {
  const pixels = ringPixels(RING_RX, RING_RY);
  const has = (x: number, y: number) =>
    pixels.some(([px, py]) => px === x && py === y);

  it('reaches the four ends of the ellipse', () => {
    expect(has(-RING_RX, 0)).toBe(true);
    expect(has(RING_RX, 0)).toBe(true);
    expect(has(0, RING_RY)).toBe(true);
    expect(has(0, -RING_RY)).toBe(true);
  });

  it('has no doubled pixels', () => {
    const keys = new Set(pixels.map(([x, y]) => `${x},${y}`));
    expect(keys.size).toBe(pixels.length);
  });

  it('has no gaps: every pixel touches another (8 ways)', () => {
    for (const [x, y] of pixels) {
      const touching = pixels.filter(
        ([ox, oy]) =>
          (ox !== x || oy !== y) &&
          Math.abs(ox - x) <= 1 &&
          Math.abs(oy - y) <= 1,
      );
      expect(touching.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('is an outline, not a filled shape', () => {
    expect(has(0, 0)).toBe(false);
  });
});

describe('ringAlpha', () => {
  it('hides the ring with no signal', () => {
    expect(ringAlpha(0, false, 123, 500)).toBe(0);
  });

  it('is fully lit in dig range', () => {
    expect(ringAlpha(0.9, true, 400, 200)).toBe(1);
  });

  it('flashes on the beep and fades towards a floor', () => {
    expect(ringAlpha(0.5, false, 0, 500)).toBe(1);
    expect(ringAlpha(0.5, false, 450, 500)).toBeLessThan(0.5);
  });

  it('is brighter between beeps when the signal is stronger', () => {
    expect(ringAlpha(0.9, false, 499, 500)).toBeGreaterThan(
      ringAlpha(0.2, false, 499, 500),
    );
  });
});
