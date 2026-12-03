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

/**
 * Whole-number scale for the interior art at UI scale k: 1x below k 1.5,
 * then 2x, 3x... Pixel art never scales by a fraction (docs/ART.md).
 * Used by the shop interior and customers (A6).
 */
export function artScale(k: number): number {
  return Math.max(1, Math.round(k));
}

/**
 * Where a design x on the shop floor lands, in game pixels. Normally that's
 * px(x, k) like the rest of the menu. But when the art is drawn smaller than
 * the layout (k 1.33 draws art at 1x), stretching only the gaps would leave
 * small furniture far apart, so the floor keeps the art's own spacing,
 * centred on the safe area: a compact shop with wallpaper either side.
 */
export function floorX(x: number, k: number): number {
  const unit = Math.min(artScale(k), k);
  return Math.round(px(480, k) + (x - 480) * unit);
}

/**
 * How big characters are drawn in the shop (you behind the counter and the
 * customers): about 1.6x the UI scale, in whole steps, so they look close up
 * like in the shop redesign (2x on a laptop window).
 */
export function shopSpriteScale(k: number): number {
  return Math.max(1, Math.round(1.6 * k));
}

/** The player's frame is 72x72 and the figure in it 62 tall, feet at the bottom. */
const KEEPER_FRAME = 72;
const KEEPER_FIGURE = 62;
/** How much of the figure shows above the counter: head and shoulders. */
const KEEPER_VISIBLE = 26;

/**
 * The shopkeeper behind the counter. Characters grow in whole steps and the
 * counter doesn't, so the figure is placed by the counter's top edge and cut
 * off inside the counter: at any window size the same part of him shows
 * above it, and his feet never stick out below.
 */
export function keeperPlacement(
  counterTop: number,
  counterBottom: number,
  scale: number,
): { top: number; rows: number } {
  const above = KEEPER_FRAME - KEEPER_FIGURE + KEEPER_VISIBLE;
  const top = counterTop - above * scale;
  const inside = Math.floor((counterBottom - top) / scale);
  return { top, rows: Math.min(KEEPER_FRAME, inside, above + 8) };
}

/** A box on screen by its edges. */
export interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Where to put a `width` x `height` box next to `thing` without covering it
 * (A12: the dig dial and the player), keeping `gap` from it and staying
 * inside `area`. It goes to the right if it fits there, else to the left,
 * level with the thing's middle; if neither side has room, it goes above or
 * below (whichever has more room), centred on the thing. Returns the box's
 * top-left corner.
 */
export function placeBeside(
  width: number,
  height: number,
  thing: Edges,
  area: Edges,
  gap: number,
): { x: number; y: number } {
  const clamp = (v: number, min: number, max: number) =>
    Math.round(Math.min(Math.max(v, min), max));
  const right = area.right - (thing.right + gap);
  const left = thing.left - gap - area.left;
  if (right >= width || left >= width) {
    const x = right >= width ? thing.right + gap : thing.left - gap - width;
    const middle = (thing.top + thing.bottom) / 2;
    return {
      x: Math.round(x),
      y: clamp(middle - height / 2, area.top, area.bottom - height),
    };
  }
  const above = thing.top - gap - area.top;
  const below = area.bottom - (thing.bottom + gap);
  const y = below >= above ? thing.bottom + gap : thing.top - gap - height;
  const centre = (thing.left + thing.right) / 2;
  return {
    x: clamp(centre - width / 2, area.left, area.right - width),
    y: clamp(y, area.top, area.bottom - height),
  };
}
