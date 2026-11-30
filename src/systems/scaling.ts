/**
 * Integer scaling for pixel art.
 *
 * If the game is scaled by a fraction (e.g. 2.08x), some game pixels end up 2
 * screen pixels wide and others 3, which looks uneven. Scaling only by whole
 * numbers (2x, 3x, 4x...) keeps every game pixel the same size; the space left
 * over becomes a dark border around the game.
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
  const fitsX = Math.floor((viewWidth * dpr) / gameWidth);
  const fitsY = Math.floor((viewHeight * dpr) / gameHeight);
  // Never go below 1 physical pixel per game pixel, even in a tiny window.
  const physicalScale = Math.max(1, Math.min(fitsX, fitsY));
  return physicalScale / dpr;
}
