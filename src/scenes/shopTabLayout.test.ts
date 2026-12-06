import { describe, expect, it } from 'vitest';
import { SHOP_TAB_REGIONS, tabView } from './shopTabLayout';

describe('shop phone tabs (M4)', () => {
  it('shows a region as big as fits, centred across', () => {
    const view = tabView(
      { x: 100, y: 50, width: 400, height: 100 },
      { x: 0, y: 40, width: 1000, height: 500 },
    );
    expect(view.zoom).toBe(2.5); // width-limited
    expect(view.viewport).toEqual({ x: 0, y: 165, width: 1000, height: 250 });
    expect(view.centre).toEqual({ x: 300, y: 100 });
  });

  it('can keep a region at the top (the floor and its top row)', () => {
    const view = tabView(
      { x: 0, y: 0, width: 960, height: 282 },
      { x: 0, y: 0, width: 960, height: 600 },
      true,
    );
    expect(view.viewport.y).toBe(0);
  });

  it("never shows another tab's panel", () => {
    // The panels in ShopScene's 960x540 design.
    const storage = { left: 12, right: 348 };
    const today = { left: 708, right: 948 };
    expect(SHOP_TAB_REGIONS.storage.x).toBeLessThanOrEqual(storage.left);
    expect(
      SHOP_TAB_REGIONS.storage.x + SHOP_TAB_REGIONS.storage.width,
    ).toBeLessThan(today.left);
    expect(SHOP_TAB_REGIONS.today.x).toBeGreaterThan(storage.right);
    expect(
      SHOP_TAB_REGIONS.today.x + SHOP_TAB_REGIONS.today.width,
    ).toBeGreaterThanOrEqual(today.right);
    // The tray tabs start below the floor (which ends at y 282).
    expect(SHOP_TAB_REGIONS.storage.y).toBeGreaterThan(282);
    expect(SHOP_TAB_REGIONS.today.y).toBeGreaterThan(282);
  });
});
