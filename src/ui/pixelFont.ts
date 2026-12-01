import Phaser from 'phaser';
import { buildFontLayout, GLYPH_HEIGHT, GLYPHS } from './pixelFontGlyphs';

/** Key to pass to this.add.bitmapText(x, y, PIXEL_FONT, 'text'). */
export const PIXEL_FONT = 'pixel';
/** Native size: use 8 for normal text, 16 or 24 for exact 2x / 3x headings. */
export const PIXEL_FONT_SIZE = 8;
/**
 * Every font pixel is drawn as a 2x2 block of game pixels (F8). The game is
 * 960x540 so art can be finer, but text this size stays readable; it looks
 * the same on screen as it did at 480x270.
 */
export const FONT_SCALE = 2;
/** Height of a line of normal-size text, in game pixels. */
export const TEXT_HEIGHT = GLYPH_HEIGHT * FONT_SCALE;

/**
 * Draws the glyphs into a texture and registers it as a Phaser bitmap font.
 * A bitmap font is a picture of every letter; Phaser copies letters from it,
 * so text stays as sharp as the rest of the pixel art (unlike normal browser
 * fonts, which are smoothed). Call once, e.g. in the first scene's create().
 */
export function registerPixelFont(scene: Phaser.Scene): void {
  if (scene.cache.bitmapFont.exists(PIXEL_FONT)) return;

  const layout = buildFontLayout(GLYPHS);
  const s = FONT_SCALE;
  const width = layout.textureWidth * s;
  const height = layout.textureHeight * s;

  const g = scene.make.graphics({}, false);
  g.fillStyle(0xffffff); // white, so setTint() can colour the text
  for (const glyph of layout.glyphs) {
    for (const [x, y] of glyph.pixels) g.fillRect(x * s, y * s, s, s);
  }
  g.generateTexture(PIXEL_FONT, width, height);
  g.destroy();

  // Same data shape Phaser's own font loaders produce, in texture pixels.
  const chars: Record<number, object> = {};
  for (const glyph of layout.glyphs) {
    const x = glyph.x * s;
    const y = glyph.y * s;
    const w = glyph.width * s;
    chars[glyph.char.charCodeAt(0)] = {
      x,
      y,
      width: w,
      height: TEXT_HEIGHT,
      centerX: Math.floor(w / 2),
      centerY: Math.floor(TEXT_HEIGHT / 2),
      xOffset: 0,
      yOffset: 0,
      xAdvance: glyph.xAdvance * s,
      data: {},
      kerning: {},
      u0: x / width,
      v0: y / height,
      u1: (x + w) / width,
      v1: (y + TEXT_HEIGHT) / height,
    };
  }

  scene.cache.bitmapFont.add(PIXEL_FONT, {
    data: {
      font: PIXEL_FONT,
      size: PIXEL_FONT_SIZE,
      lineHeight: (GLYPH_HEIGHT + 2) * s,
      chars,
    },
    texture: PIXEL_FONT,
    frame: null,
  });
}
