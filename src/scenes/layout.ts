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

/**
 * Phone layout (M4). A phone in landscape is only 320-430 CSS px tall, so
 * the 960x540 design shrinks to 5 px text and 15 px buttons there. Below
 * this window height the screens that support it switch to the phone
 * layout: the same design numbers, but fitted to a much smaller box
 * (COMPACT_WIDTH x COMPACT_HEIGHT), so they show less at once at about the
 * physical size a laptop shows. Tablets (744+) never get it.
 */
export const COMPACT_BELOW_CSS_HEIGHT = 500;
export const COMPACT_WIDTH = 480;
export const COMPACT_HEIGHT = 224;

/**
 * True on a phone-sized screen: the window is under COMPACT_BELOW_CSS_HEIGHT
 * CSS pixels tall. `cssZoom` is CSS pixels per game pixel (scale.zoom).
 */
export function isCompact(screenHeight: number, cssZoom: number): boolean {
  return cssZoom > 0 && screenHeight * cssZoom < COMPACT_BELOW_CSS_HEIGHT;
}

/** How a screen lays itself out: its UI scale and the box to fit into. */
export interface ScreenFit {
  /** The phone layout (see isCompact). */
  compact: boolean;
  /** Multiply design lengths by this (px, fontSize...), like uiScale. */
  k: number;
  /** The centred box to lay out in, in game pixels. */
  safe: Rect;
}

/**
 * The UI scale and safe area for a screen that has a phone layout. On
 * desktops and tablets it's exactly uiScale and safeArea; on a phone k
 * fits the COMPACT_WIDTH x COMPACT_HEIGHT box to the screen instead, so a
 * design length comes out at about the same size in CSS pixels as on a
 * laptop (1.5 CSS px per design pixel on a 734x343 phone, 1.44 on a
 * 1440x778 laptop window).
 */
export function screenFit(
  screenWidth: number,
  screenHeight: number,
  cssZoom: number,
): ScreenFit {
  if (!isCompact(screenHeight, cssZoom)) {
    const k = uiScale(screenWidth, screenHeight);
    return { compact: false, k, safe: safeArea(screenWidth, screenHeight, k) };
  }
  const k = Math.max(
    1,
    Math.min(screenWidth / COMPACT_WIDTH, screenHeight / COMPACT_HEIGHT),
  );
  const width = px(COMPACT_WIDTH, k);
  const height = px(COMPACT_HEIGHT, k);
  return {
    compact: true,
    k,
    safe: {
      x: Math.floor((screenWidth - width) / 2),
      y: Math.floor((screenHeight - height) / 2),
      width,
      height,
    },
  };
}

/** screenFit for a scene's current size and zoom. */
export function sceneFit(scene: {
  scale: { width: number; height: number; zoom: number };
}): ScreenFit {
  const { width, height, zoom } = scene.scale;
  return screenFit(width, height, zoom);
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

/** Rows of the keeper picture above the counter: hair to waist. */
const KEEPER_VISIBLE = 44;
/** Rows in the keeper picture: a few more hide behind the counter. */
export const KEEPER_ROWS = KEEPER_VISIBLE + 6;

/**
 * The shopkeeper behind the counter: the keeper picture at the
 * customers' scale, the waist at the counter's top edge.
 */
export function keeperTop(counterTop: number, k: number): number {
  return counterTop - KEEPER_VISIBLE * shopSpriteScale(k);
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
