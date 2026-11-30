import Phaser from 'phaser';
import { buildFontLayout, GLYPH_HEIGHT, GLYPHS } from './pixelFontGlyphs';

/** Key to pass to this.add.bitmapText(x, y, PIXEL_FONT, 'text'). */
export const PIXEL_FONT = 'pixel';
/** Native size: use 8 for normal text, 16 or 24 for exact 2x / 3x headings. */
export const PIXEL_FONT_SIZE = 8;

/**
 * Draws the glyphs into a texture and registers it as a Phaser bitmap font.
 * A bitmap font is a picture of every letter; Phaser copies letters from it,
 * so text stays as sharp as the rest of the pixel art (unlike normal browser
 * fonts, which are smoothed). Call once, e.g. in the first scene's create().
 */
export function registerPixelFont(scene: Phaser.Scene): void {
  if (scene.cache.bitmapFont.exists(PIXEL_FONT)) return;

  const layout = buildFontLayout(GLYPHS);

  const g = scene.make.graphics({}, false);
  g.fillStyle(0xffffff); // white, so setTint() can colour the text
  for (const glyph of layout.glyphs) {
    for (const [x, y] of glyph.pixels) g.fillRect(x, y, 1, 1);
  }
  g.generateTexture(PIXEL_FONT, layout.textureWidth, layout.textureHeight);
  g.destroy();

  // Same data shape Phaser's own font loaders produce.
  const chars: Record<number, object> = {};
  for (const glyph of layout.glyphs) {
    chars[glyph.char.charCodeAt(0)] = {
      x: glyph.x,
      y: glyph.y,
      width: glyph.width,
      height: GLYPH_HEIGHT,
      centerX: Math.floor(glyph.width / 2),
      centerY: Math.floor(GLYPH_HEIGHT / 2),
      xOffset: 0,
      yOffset: 0,
      xAdvance: glyph.xAdvance,
      data: {},
      kerning: {},
      u0: glyph.x / layout.textureWidth,
      v0: glyph.y / layout.textureHeight,
      u1: (glyph.x + glyph.width) / layout.textureWidth,
      v1: (glyph.y + GLYPH_HEIGHT) / layout.textureHeight,
    };
  }

  scene.cache.bitmapFont.add(PIXEL_FONT, {
    data: {
      font: PIXEL_FONT,
      size: PIXEL_FONT_SIZE,
      lineHeight: GLYPH_HEIGHT + 2,
      chars,
    },
    texture: PIXEL_FONT,
    frame: null,
  });
}
