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
  load.bitmapFont(PIXEL_FONT, 'assets/fonts/m5x7.png', 'assets/fonts/m5x7.xml');
  load.bitmapFont(
    PIXEL_FONT_BOLD,
    'assets/fonts/m5x7-bold.png',
    'assets/fonts/m5x7-bold.xml',
  );
  for (const key of [SHOP_FONT, LABEL_FONT]) {
    load.bitmapFont(key, `assets/fonts/${key}.png`, `assets/fonts/${key}.xml`);
  }
}

/**
 * The shop redesign's fonts (docs/design/shop-redesign): Pixelify Sans for
 * text, Silkscreen for small capital labels. Same size convention as the
 * pixel font (size 8 = capitals TEXT_HEIGHT tall), but stored large and drawn
 * smoothed (smoothFonts), so any size works, like in the mockup.
 */
export const SHOP_FONT = 'pixelify-sans';
export const LABEL_FONT = 'silkscreen';

/**
 * Draws the shop fonts smoothed when they're shrunk (the game draws pixel
 * art without smoothing). Call once after loading (BootScene does).
 */
export function smoothFonts(textures: Phaser.Textures.TextureManager): void {
  for (const key of [SHOP_FONT, LABEL_FONT]) {
    textures.get(key).setFilter(1); // Phaser.Textures.FilterMode.LINEAR
  }
}
