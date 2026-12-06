import type Phaser from 'phaser';
import { px, screenFit, uiScale } from '../scenes/layout';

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

/** Side of the pause button in the 960x540 design (pauseButton.ts). */
export const PAUSE_DESIGN_SIZE = 31.2;

/**
 * The top band's sizes for a screen, in game pixels. On desktops and
 * tablets they're the constants above (the band doesn't grow with the UI
 * scale). On a phone (M4, layout.ts) they'd come out 21 CSS px tall with
 * 5 px numbers, so there they follow the phone layout's scale instead: a
 * band 42-46 CSS px tall (an easy tap), 40 px buttons and plaques, and
 * 14 px numbers like a laptop's.
 */
export interface HudBand {
  compact: boolean;
  /** Room the top row takes. */
  height: number;
  centreY: number;
  margin: number;
  gap: number;
  /** Side of the pause button; the plaques and End run are as tall. */
  box: number;
  /** The outline around the box (outside it). */
  line: number;
  /** Font pixels of the band's numbers (timer, money, bag count). */
  textScale: number;
  /** Font pixels of words: End run, the Dig button. */
  labelScale: number;
  /** Pixel size of a plaque's 8x8 icon. */
  iconUnit: number;
  /** Multiplies a plaque's fixed paddings. */
  pad: number;
  /** Room kept free at the bottom. */
  bottom: number;
}

export function hudBand(
  width: number,
  height: number,
  cssZoom: number,
): HudBand {
  const fit = screenFit(width, height, cssZoom);
  if (!fit.compact) {
    const k = uiScale(width, height);
    const box = Math.min(px(PAUSE_DESIGN_SIZE, k), HUD_BAND_HEIGHT - 12);
    return {
      compact: false,
      height: HUD_BAND_HEIGHT,
      centreY: HUD_CENTRE_Y,
      margin: HUD_MARGIN,
      gap: HUD_GAP,
      box,
      line: Math.max(2, px(2, k)),
      textScale: HUD_TEXT_SCALE,
      labelScale: HUD_TEXT_SCALE,
      iconUnit: box >= 36 ? 3 : 2,
      pad: 1,
      bottom: HUD_BOTTOM_HEIGHT,
    };
  }
  // Lengths of the phone layout's 480x224 design, scaled by its k.
  const k = fit.k;
  const band = px(30, k);
  const box = px(22, k);
  return {
    compact: true,
    height: band,
    centreY: Math.floor(band / 2),
    margin: px(6, k),
    gap: px(5, k),
    box,
    line: Math.max(2, px(2, k)),
    textScale: Math.max(2, Math.round((9 * k) / 7)), // 9 px capitals
    labelScale: Math.max(2, Math.round(k)), // 7 px capitals
    iconUnit: Math.max(2, Math.round(box / 14)),
    // The desktop paddings are game pixels at about 1 CSS px each; a phone
    // design pixel is about 1.5 CSS px.
    pad: k / 1.5,
    bottom: px(8, k),
  };
}

/** hudBand for a scene's current size and zoom. */
export function sceneBand(scene: Phaser.Scene): HudBand {
  const { width, height, zoom } = scene.scale;
  return hudBand(width, height, zoom);
}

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
  bandHeight = HUD_BAND_HEIGHT,
): void {
  const hit = object.input?.hitArea as Phaser.Geom.Rectangle | undefined;
  if (!hit) return;
  hit.setTo(
    left - object.x + object.displayOriginX,
    -object.y + object.displayOriginY,
    right - left,
    bandHeight,
  );
}
