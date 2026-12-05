import { describe, expect, it } from 'vitest';
import { px } from './layout';
import { rowAtThumb, scrollThumb, storageGridLayout } from './storageGrid';

/** The storage grid's area in ShopScene: 312 x 134 design px. */
const layoutAt = (k: number) => storageGridLayout(k, px(312, k), px(134, k));

describe('storageGridLayout', () => {
  it('never draws icons below 2x, and they always fit their slot', () => {
    for (let k = 1; k <= 3; k += 0.01) {
      const grid = layoutAt(k);
      expect(grid.iconScale).toBeGreaterThanOrEqual(2);
      expect(grid.iconScale * 24 + 8).toBeLessThanOrEqual(grid.slot);
      expect(grid.width).toBeLessThanOrEqual(px(312, k));
      expect(grid.height).toBeLessThanOrEqual(px(134, k));
      expect(grid.columns).toBeGreaterThanOrEqual(5);
      expect(grid.rows).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps 7 x 3 at 2x in the owner window (k 1.44)', () => {
    expect(layoutAt(1.44)).toMatchObject({ columns: 7, rows: 3, iconScale: 2 });
  });

  it('uses 2x with bigger slots at 1080p fullscreen (k 1)', () => {
    expect(layoutAt(1)).toMatchObject({ iconScale: 2, columns: 5, rows: 2 });
  });

  it('uses 3x at 1536x730 with 125% scaling (k 1.69)', () => {
    expect(layoutAt(1.69).iconScale).toBe(3);
  });
});

describe('scroll bar', () => {
  it('has no thumb when everything fits', () => {
    expect(scrollThumb(3, 3, 0, 100, 10)).toBeNull();
    expect(rowAtThumb(3, 2, 50, 100, 10)).toBe(0);
  });

  it('sizes the thumb by the share shown and moves it with the scroll', () => {
    expect(scrollThumb(3, 6, 0, 100, 10)).toEqual({ offset: 0, length: 50 });
    expect(scrollThumb(3, 6, 3, 100, 10)).toEqual({ offset: 50, length: 50 });
    // Never shorter than the minimum.
    expect(scrollThumb(3, 300, 0, 100, 10)?.length).toBe(10);
  });

  it('turns a drag position into a row, clamped to the ends', () => {
    expect(rowAtThumb(3, 6, 0, 100, 10)).toBe(0);
    expect(rowAtThumb(3, 6, 50, 100, 10)).toBe(2);
    expect(rowAtThumb(3, 6, 100, 100, 10)).toBe(3);
    expect(rowAtThumb(3, 6, 500, 100, 10)).toBe(3);
  });
});
