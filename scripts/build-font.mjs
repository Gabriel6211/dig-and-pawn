// Turns the game's fonts into BMFonts: one PNG with every letter on it, plus
// an XML file saying where each letter is. Phaser loads that pair with
// this.load.bitmapFont(). Run it only when a font changes:
//
//   node scripts/build-font.mjs
//
// - m5x7 (art/fonts/m5x7.ttf, CC0, by Daniel Linssen): the game's font, drawn
//   at 2x. It's drawn on a pixel grid (one font pixel is 64 font units), so
//   we test the centre of every pixel: inside the outline means lit. That
//   gives exactly the pixels the designer drew, with no blur.
// - Pixelify Sans and Silkscreen (art/fonts, SIL Open Font License): the shop
//   redesign's fonts (docs/design/shop-redesign). Built the same way but at a
//   high resolution, and drawn smoothed in the game (PreloadScene), so they
//   can be any size, like in the mockup.
//
// Every font uses the same size convention as m5x7: at size 8 its capitals
// are 14 px tall (TEXT_HEIGHT), so layout code works with any of them.
import { mkdirSync, writeFileSync } from 'node:fs';
import opentype from 'opentype.js';
import { encodePng } from './png.mjs';

const OUT_DIR = 'public/assets/fonts';
const CHARS = Array.from({ length: 126 - 32 + 1 }, (_, i) =>
  String.fromCharCode(32 + i),
);
/** Capitals are this tall (px) at size 8, for every font. */
const CAP_AT_SIZE_8 = 14;

const FONTS = [
  {
    source: 'art/fonts/m5x7.ttf',
    name: 'm5x7',
    credit: 'm5x7 by Daniel Linssen (https://managore.itch.io/m5x7), CC0 1.0.',
    unitsPerPixel: 64,
    /** Rows above the baseline (capitals are 7 tall) and below it. */
    ascent: 7,
    descent: 2,
    capRows: 7,
    /** Top of one line to the top of the next: a 2 px gap under descenders. */
    lineHeight: 11,
    /** Each font pixel is a 2x2 block (F8), so size 8 draws 2x text. */
    scale: 2,
    atlasWidth: 128,
  },
  {
    // m5x7 bold, for the shop's titles (the mockup's font-weight 700): every
    // letter drawn again one font pixel to the right, and 1 px wider apart.
    source: 'art/fonts/m5x7.ttf',
    name: 'm5x7-bold',
    credit:
      'm5x7 by Daniel Linssen (https://managore.itch.io/m5x7), CC0 1.0, thickened.',
    unitsPerPixel: 64,
    ascent: 7,
    descent: 2,
    capRows: 7,
    lineHeight: 11,
    scale: 2,
    atlasWidth: 128,
    bold: true,
  },
  {
    source: 'art/fonts/pixelify-sans.ttf',
    name: 'pixelify-sans',
    credit:
      'Pixelify Sans by Stefie Justprince, SIL Open Font License 1.1 (art/fonts/pixelify-sans-LICENSE.txt).',
    // Capitals (631 units) 28 px tall: fine enough to shrink smoothly.
    unitsPerPixel: 631 / 28,
    ascent: 36,
    descent: 10,
    capRows: 28,
    lineHeight: 50,
    scale: 1,
    atlasWidth: 1024,
  },
  {
    source: 'art/fonts/silkscreen.ttf',
    name: 'silkscreen',
    credit:
      'Silkscreen by Jason Kottke, SIL Open Font License 1.1 (art/fonts/silkscreen-LICENSE.txt).',
    // A 5 px tall pixel font (125 units a pixel), each pixel stored 4x4.
    unitsPerPixel: 125 / 4,
    ascent: 28,
    descent: 8,
    capRows: 20,
    lineHeight: 36,
    scale: 1,
    atlasWidth: 1024,
  },
];

/** Splits a glyph path into closed polygons (m5x7 only uses straight lines). */
function polygons(path) {
  const result = [];
  let current = [];
  for (const cmd of path.commands) {
    if (cmd.type === 'M') {
      if (current.length) result.push(current);
      current = [[cmd.x, cmd.y]];
    } else if (cmd.type === 'L') current.push([cmd.x, cmd.y]);
    else if (cmd.type === 'Z') {
      if (current.length) result.push(current);
      current = [];
    } else throw new Error(`Unexpected curve "${cmd.type}" in a pixel font`);
  }
  if (current.length) result.push(current);
  return result;
}

function cross(x1, y1, x2, y2, x, y) {
  return (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1);
}

/** Non-zero winding rule: is the point inside the outline? */
function inside(polys, x, y) {
  let winding = 0;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      if (y1 <= y && y2 > y && cross(x1, y1, x2, y2, x, y) > 0) winding++;
      else if (y1 > y && y2 <= y && cross(x1, y1, x2, y2, x, y) < 0) winding--;
    }
  }
  return winding !== 0;
}

function buildFont(cfg) {
  const font = opentype.loadSync(cfg.source);
  const cellHeight = cfg.ascent + cfg.descent;
  const glyphs = CHARS.map((char) => {
    const glyph = font.charToGlyph(char);
    if (glyph.index === 0) throw new Error(`${cfg.name} has no "${char}"`);
    let advance = Math.round(glyph.advanceWidth / cfg.unitsPerPixel);
    const polys = polygons(glyph.path);
    // Lit pixels as [column, row], row 0 = top of the cell.
    let pixels = [];
    for (let row = 0; row < cellHeight; row++) {
      for (let col = 0; col < advance + 2; col++) {
        const x = (col + 0.5) * cfg.unitsPerPixel;
        const y = (cfg.ascent - row - 0.5) * cfg.unitsPerPixel;
        if (inside(polys, x, y)) pixels.push([col, row]);
      }
    }
    if (cfg.bold && pixels.length) {
      // Each lit pixel also lights the one to its right.
      const lit = new Set(pixels.map(([c, r]) => `${c},${r}`));
      for (const [c, r] of pixels) lit.add(`${c + 1},${r}`);
      pixels = [...lit].map((key) => key.split(',').map(Number));
      advance += 1;
    }
    // Trim to the lit area so the atlas only stores what's drawn.
    const cols = pixels.map(([c]) => c);
    const rows = pixels.map(([, r]) => r);
    const left = pixels.length ? Math.min(...cols) : 0;
    const top = pixels.length ? Math.min(...rows) : 0;
    const width = pixels.length ? Math.max(...cols) - left + 1 : 0;
    const height = pixels.length ? Math.max(...rows) - top + 1 : 0;
    return { char, advance, pixels, left, top, width, height, x: 0, y: 0 };
  });

  // Pack the letters left to right in rows, 1 px apart so they never bleed.
  let packX = 0;
  let packY = 0;
  for (const g of glyphs) {
    if (packX + g.width > cfg.atlasWidth) {
      packX = 0;
      packY += cellHeight + 1;
    }
    g.x = packX;
    g.y = packY + g.top;
    packX += g.width + 1;
  }
  const atlasHeight = packY + cellHeight;

  // White pixels, so setTint() can colour the text in the game.
  const SCALE = cfg.scale;
  const W = cfg.atlasWidth * SCALE;
  const H = atlasHeight * SCALE;
  const rgba = new Uint8Array(W * H * 4);
  for (const g of glyphs) {
    for (const [c, r] of g.pixels) {
      const x0 = (g.x + c - g.left) * SCALE;
      const y0 = (g.y + r - g.top) * SCALE;
      for (let dy = 0; dy < SCALE; dy++) {
        for (let dx = 0; dx < SCALE; dx++) {
          rgba.set([255, 255, 255, 255], ((y0 + dy) * W + x0 + dx) * 4);
        }
      }
    }
  }
  const S = (n) => n * SCALE;
  // Text's y is the top of the capitals: shift rows so the cap top is 0.
  const capTop = cfg.ascent - cfg.capRows;
  // The size whose capitals are CAP_AT_SIZE_8 * size / 8 tall.
  const size = (8 * S(cfg.capRows)) / CAP_AT_SIZE_8;

  const charLines = glyphs.map(
    (g) =>
      `    <char id="${g.char.charCodeAt(0)}" x="${S(g.x)}" y="${S(g.y)}" ` +
      `width="${S(g.width)}" height="${S(g.height)}" xoffset="${S(g.left)}" ` +
      `yoffset="${S(g.top - capTop)}" xadvance="${S(g.advance)}" page="0" chnl="15"/>`,
  );
  const xml = `<?xml version="1.0"?>
<!-- Generated by scripts/build-font.mjs from ${cfg.source}. Don't edit by hand. -->
<!-- ${cfg.credit} -->
<font>
  <info face="${cfg.name}" size="${size}" bold="0" italic="0" smooth="0"/>
  <common lineHeight="${S(cfg.lineHeight)}" base="${S(cfg.capRows)}" scaleW="${W}" scaleH="${H}" pages="1"/>
  <pages>
    <page id="0" file="${cfg.name}.png"/>
  </pages>
  <chars count="${glyphs.length}">
${charLines.join('\n')}
  </chars>
</font>
`;

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${OUT_DIR}/${cfg.name}.png`, encodePng(W, H, rgba));
  writeFileSync(`${OUT_DIR}/${cfg.name}.xml`, xml);
  console.log(
    `Wrote ${OUT_DIR}/${cfg.name}.png and .xml (${glyphs.length} glyphs)`,
  );
}

for (const cfg of FONTS) buildFont(cfg);
