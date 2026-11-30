import { describe, expect, it } from 'vitest';
import {
  buildFontLayout,
  GLYPH_HEIGHT,
  GLYPH_WIDTH,
  GLYPHS,
} from './pixelFontGlyphs';

describe('pixel font glyphs', () => {
  it('covers every printable ASCII character', () => {
    for (let code = 32; code <= 126; code++) {
      expect(GLYPHS[String.fromCharCode(code)]).toBeDefined();
    }
  });

  it('draws every glyph on a 5x8 grid using only # and .', () => {
    for (const [char, art] of Object.entries(GLYPHS)) {
      const rows = art.split('|');
      expect(rows, `rows of '${char}'`).toHaveLength(GLYPH_HEIGHT);
      for (const row of rows) {
        expect(row, `row of '${char}'`).toMatch(
          new RegExp(`^[#.]{${GLYPH_WIDTH}}$`),
        );
      }
    }
  });
});

describe('buildFontLayout', () => {
  const layout = buildFontLayout(GLYPHS);
  const glyph = (c: string) => layout.glyphs.find((g) => g.char === c)!;

  it('trims narrow glyphs so they take less space', () => {
    expect(glyph('i').width).toBeLessThan(glyph('m').width);
    expect(glyph('.').width).toBe(1);
  });

  it('gives the space a fixed width even though it has no pixels', () => {
    expect(glyph(' ').width).toBe(3);
    expect(glyph(' ').pixels).toHaveLength(0);
  });

  it('adds one pixel of spacing after each glyph', () => {
    expect(glyph('A').xAdvance).toBe(glyph('A').width + 1);
  });

  it('keeps every pixel inside the texture', () => {
    for (const g of layout.glyphs) {
      for (const [x, y] of g.pixels) {
        expect(x).toBeLessThan(layout.textureWidth);
        expect(y).toBeLessThan(layout.textureHeight);
      }
    }
  });
});
