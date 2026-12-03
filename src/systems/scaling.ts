/**
 * Integer scaling for pixel art.
 *
 * If the game is scaled by a fraction (e.g. 2.08x), some game pixels end up 2
 * screen pixels wide and others 3, which looks uneven. Scaling only by whole
 * numbers (2x, 3x, 4x...) keeps every game pixel the same size. The space left
 * over is filled by showing a bit more of the game (computeViewport).
 *
 * Browsers measure sizes in "CSS pixels", but screens can have more physical
 * pixels than that (devicePixelRatio: 2 on Retina Macs, 1.25 or 1.5 on many
 * Windows laptops). We pick a whole number of PHYSICAL pixels per game pixel,
 * then convert back to the CSS zoom Phaser needs.
 */
export function integerZoom(
  viewWidth: number,
  viewHeight: number,
  gameWidth: number,
  gameHeight: number,
  devicePixelRatio = 1,
): number {
  const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
  const fitsX = Math.floor(Math.round(viewWidth * dpr) / gameWidth);
  const fitsY = Math.floor(Math.round(viewHeight * dpr) / gameHeight);
  // Never go below 1 physical pixel per game pixel, even in a tiny window.
  const physicalScale = Math.max(1, Math.min(fitsX, fitsY));
  return physicalScale / dpr;
}

export interface Viewport {
  /** CSS pixels per game pixel (always a whole number of physical pixels). */
  zoom: number;
  /** Game area in game pixels. Never smaller than the minimum size. */
  width: number;
  height: number;
  /**
   * Where the canvas's corner goes in the window, in CSS pixels. 0 unless the
   * window is smaller than the minimum area; then it's negative, to centre it.
   */
  left: number;
  top: number;
}

/**
 * Integer zoom PLUS a game area that grows to fill the window.
 *
 * The zoom is picked so the minimum area (480x270) always fits. Instead of
 * leaving the leftover space as a black border, the game area is enlarged to
 * cover it: a bigger window shows a bit more of the world around the edges.
 * The area is rounded UP to whole game pixels, so the last row and column may
 * hang slightly off the bottom and right of the window. Rounding down would
 * leave a thin dark line along an edge at many window sizes.
 */
export function computeViewport(
  viewWidth: number,
  viewHeight: number,
  minWidth: number,
  minHeight: number,
  devicePixelRatio = 1,
): Viewport {
  const zoom = integerZoom(
    viewWidth,
    viewHeight,
    minWidth,
    minHeight,
    devicePixelRatio,
  );
  const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
  // Count in physical pixels: those are whole numbers, so rounding is exact.
  const scale = Math.round(zoom * dpr);
  const screenWidth = Math.round(viewWidth * dpr);
  const screenHeight = Math.round(viewHeight * dpr);
  const width = Math.max(minWidth, Math.ceil(screenWidth / scale));
  const height = Math.max(minHeight, Math.ceil(screenHeight / scale));
  const offset = (screen: number, size: number) => {
    const extra = size * scale - screen;
    return extra < scale ? 0 : -Math.floor(extra / 2) / dpr;
  };
  return {
    zoom,
    width,
    height,
    left: offset(screenWidth, width),
    top: offset(screenHeight, height),
  };
}
