import type Phaser from 'phaser';

/**
 * The game's font (A7): m5x7 by Daniel Linssen (CC0), as a bitmap font.
 *
 * A bitmap font is a picture of every letter plus a map of where each one is;
 * Phaser copies letters from it, so text stays as sharp as the rest of the
 * pixel art (normal browser fonts get smoothed). The files in
 * public/assets/fonts/ are made from art/fonts/m5x7.ttf by
 * scripts/build-font.mjs.
 */

/** Key to pass to this.add.bitmapText(x, y, PIXEL_FONT, 'text'). */
export const PIXEL_FONT = 'pixel';
/**
 * Normal text size. Use fontSize(8, k) from scenes/layout.ts so text grows in
 * whole steps with the UI scale; 16 is a heading (twice as big).
 */
export const PIXEL_FONT_SIZE = 8;
/**
 * Every font pixel is a 2x2 block of game pixels (F8). The game is 960x540 so
 * art can be finer, but text this size stays readable. The PNG is already
 * drawn at 2x, so size 8 is never stretched.
 */
export const FONT_SCALE = 2;
/**
 * Height of the capital letters at size 8, in game pixels (7 font pixels).
 * Text's y is the top of the capitals; g, j, p, q, y hang 4 px lower. Use it
 * to centre a line of text in a box.
 */
export const TEXT_HEIGHT = 7 * FONT_SCALE;

/**
 * m5x7 bold: each letter drawn again one font pixel to the right (made by
 * scripts/build-font.mjs). The shop uses it where the mockup's text is bold.
 */
export const PIXEL_FONT_BOLD = 'm5x7-bold';

/**
 * m5x7 redrawn with 10 px capitals at 1x: the crisp step between m5x7 at 1x
 * (7 px) and 2x (14 px). Made by scripts/build-font.mjs.
 */
export const PIXEL_FONT_MID = 'm5x7-mid';
/** Its 1x size: like every font here, size 8 would be 14 px capitals. */
const PIXEL_FONT_MID_SIZE = (PIXEL_FONT_SIZE * 10) / TEXT_HEIGHT;

/**
 * Heavy block capitals for the title screen (A15): m5x7's capital N and W are
 * big small letters, which looks odd in large text. Small letters show as
 * capitals. Drawn in art/fonts/block.txt, with A-Z, 0-9 and & $ - . '
 */
export const PIXEL_FONT_BLOCK = 'block';

/**
 * Block capitals at a whole-number scale for a `cap` that fits m5x7. Rounded
 * down, because the letters are wider.
 */
export function blockFontFor(cap: number): {
  font: string;
  size: number;
  height: number;
} {
  const n = Math.max(1, Math.floor(cap / 6.2));
  return { font: PIXEL_FONT_BLOCK, size: pixelFontSize(n), height: 7 * n };
}

/**
 * The font and whole-number scale whose capitals are closest to `cap` game
 * pixels: 7, 10, 14, 20, 21...
 */
export function bodyFontFor(cap: number): {
  font: string;
  size: number;
  height: number;
} {
  const steps = [1, 2, 3, 4, 5, 6].flatMap((n) => [
    { font: PIXEL_FONT, size: pixelFontSize(n), height: 7 * n },
    { font: PIXEL_FONT_MID, size: PIXEL_FONT_MID_SIZE * n, height: 10 * n },
  ]);
  return steps.reduce((best, step) =>
    Math.abs(step.height - cap) < Math.abs(best.height - cap) ? step : best,
  );
}

/**
 * The bitmapText size that draws every font pixel as `scale` game pixels
 * (1x, 2x, 3x...), so the letters stay crisp and evenly thick. Capitals are
 * then 7 * scale game pixels tall.
 */
export function pixelFontSize(scale: number): number {
  return (PIXEL_FONT_SIZE * scale) / FONT_SCALE;
}

/**
 * The whole-number font scale closest to a mockup text size (its CSS px at
 * 1600x900, whose capitals are 0.63 of the size), at 0.6 and UI scale k.
 */
export function mockupFontScale(mockupPx: number, k: number): number {
  return Math.max(1, Math.round((mockupPx * 0.6 * 0.63 * k) / 7));
}

/** Queues the font files. Call from a scene's preload() (BootScene does). */
export function loadPixelFont(load: Phaser.Loader.LoaderPlugin): void {
  load.bitmapFont(
    PIXEL_FONT_MID,
    'assets/fonts/m5x7-mid.png',
    'assets/fonts/m5x7-mid.xml',
  );
  // Phaser rounds the XML's size (5.71) down; the exact one keeps 1x at 1x.
  load.once('complete', () => {
    load.scene.cache.bitmapFont.get(PIXEL_FONT_MID).data.size =
      PIXEL_FONT_MID_SIZE;
  });
  load.bitmapFont(PIXEL_FONT, 'assets/fonts/m5x7.png', 'assets/fonts/m5x7.xml');
  load.bitmapFont(
    PIXEL_FONT_BLOCK,
    'assets/fonts/block.png',
    'assets/fonts/block.xml',
  );
  load.bitmapFont(
    PIXEL_FONT_BOLD,
    'assets/fonts/m5x7-bold.png',
    'assets/fonts/m5x7-bold.xml',
  );
}
