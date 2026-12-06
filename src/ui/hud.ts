import type Phaser from 'phaser';

/**
 * The top band (A7): money and pause (UIScene, on every screen) and the run's
 * timer and bag count (RunScene) are wooden plaques (hudPlaque.ts, A15), all
 * as tall as the pause button (pauseButton.ts), on one centre line, so the band reads as a single row.
 */
export const HUD_MARGIN = 16;
/** Room the top row takes; the player stays below it. */
export const HUD_BAND_HEIGHT = 64;
export const HUD_CENTRE_Y = HUD_BAND_HEIGHT / 2;
/** Room kept free at the bottom of the run (the find card and the dig dial stay above it). */
export const HUD_BOTTOM_HEIGHT = 40;
/** Font pixels of all text in the band, at every window size. */
export const HUD_TEXT_SCALE = 2;
/** Space between things in the band. */
export const HUD_GAP = 12;

/**
 * Makes a top-band button easy to tap (M2): its hit area becomes the band's
 * whole height, from `left` to `right` on screen. Only the invisible area
 * grows, never the drawing. Nothing else in the band is clickable, so the
 * mouse doesn't notice. Call it again after the button moves or resizes.
 *
 * Works for containers (Button, HudPlaque) with a rectangle hit area, which
 * Phaser measures from half the container's size left of and above its x/y.
 */
export function fillBandHeight(
  object: Phaser.GameObjects.Container,
  left: number,
  right: number,
): void {
  const hit = object.input?.hitArea as Phaser.Geom.Rectangle | undefined;
  if (!hit) return;
  hit.setTo(
    left - object.x + object.displayOriginX,
    -object.y + object.displayOriginY,
    right - left,
    HUD_BAND_HEIGHT,
  );
}
