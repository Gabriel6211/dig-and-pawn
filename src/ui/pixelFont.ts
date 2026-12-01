import type Phaser from 'phaser';

/**
 * The game's font: m5x7 by Daniel Linssen (CC0), as a bitmap font.
 *
 * A bitmap font is a picture of every letter plus a map of where each one is;
 * Phaser copies letters from it, so text stays as sharp as the rest of the
 * pixel art (normal browser fonts get smoothed). The files are made from
 * art/fonts/m5x7.ttf by scripts/build-font.mjs.
 */

/** Key to pass to this.add.bitmapText(x, y, PIXEL_FONT, 'text'). */
export const PIXEL_FONT = 'pixel';
/** Native size: use 8 for normal text, 16 or 24 for exact 2x / 3x headings. */
export const PIXEL_FONT_SIZE = 8;
/**
 * Capital letters are 7 px tall; g, j, p, q, y hang 2 px lower. Text's y is
 * the top of the capitals.
 */
export const FONT_CAP_HEIGHT = 7;

/** Queues the font files. Call from a scene's preload(). */
export function loadPixelFont(load: Phaser.Loader.LoaderPlugin): void {
  load.bitmapFont(PIXEL_FONT, 'assets/fonts/m5x7.png', 'assets/fonts/m5x7.xml');
}
