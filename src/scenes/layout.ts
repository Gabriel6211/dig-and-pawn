/**
 * Screen layout rules shared by every scene.
 *
 * The game area is at least MIN_WIDTH x MIN_HEIGHT game pixels but grows with
 * the window (see systems/scaling.ts). So:
 * - Put essential content inside the SAFE AREA: a MIN_WIDTH x MIN_HEIGHT box
 *   centred on the screen. It is always fully visible.
 * - Anchor HUD bits (money, timer, buttons) to screen edges or corners, e.g.
 *   "16 px from the right edge", so they stay in the corners on any size.
 * - Fill backgrounds to the full width/height so there are no empty strips.
 * - Re-run your layout when the scene gets a 'resize' event.
 */
export const MIN_WIDTH = 960;
export const MIN_HEIGHT = 540;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The centred box menus lay themselves out in, in whole game pixels.
 * With the default `k = 1` it's the MIN_WIDTH x MIN_HEIGHT safe area; with a
 * UI scale (see uiScale) it's that box made k times bigger.
 */
export function safeArea(
  screenWidth: number,
  screenHeight: number,
  k = 1,
): Rect {
  const width = px(MIN_WIDTH, k);
  const height = px(MIN_HEIGHT, k);
  return {
    x: Math.floor((screenWidth - width) / 2),
    y: Math.floor((screenHeight - height) / 2),
    width,
    height,
  };
}

/**
 * UI scale for menus (F8): how many times the 960x540 design fits on the
 * screen, never below 1. A 1080p monitor gives 1; a laptop browser window
 * that shows 1440x778 game pixels gives about 1.44.
 *
 * Menus multiply their layout numbers by it with px(), so boxes, slots and
 * buttons grow to fill big windows. That stays crisp: a box can be any whole
 * number of pixels. Only pixel art and text can't be stretched by a fraction,
 * so text grows in whole steps instead (fontSize). The beach in the Run scene
 * doesn't use it: a bigger window just shows more beach.
 */
export function uiScale(screenWidth: number, screenHeight: number): number {
  return Math.max(
    1,
    Math.min(screenWidth / MIN_WIDTH, screenHeight / MIN_HEIGHT),
  );
}

/** A length from the 960x540 design, scaled by k and rounded to whole pixels. */
export function px(length: number, k: number): number {
  return Math.round(length * k);
}

/**
 * A bitmapText size for UI scale k. `base` is the size the 960x540 design
 * uses (8 for normal text, 16 for headings). The font is drawn at 2x, so 8 =
 * 2x, 12 = 3x, 16 = 4x: every font pixel stays a whole number of pixels.
 */
export function fontSize(base: number, k: number): number {
  const step = Math.max(2, Math.round(2 * k)); // 2x, 3x, 4x... for size 8
  return (base * step) / 2;
}
