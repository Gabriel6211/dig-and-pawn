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
//
// Every font uses the same size convention as m5x7: at size 8 its capitals
// are 14 px tall (TEXT_HEIGHT), so layout code works with any of them.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import opentype from 'opentype.js';
import { encodePng } from './png.mjs';

const OUT_DIR = 'public/assets/fonts';
const ASCII = Array.from({ length: 126 - 32 + 1 }, (_, i) =>
  String.fromCharCode(32 + i),
);
/** What each translation needs on top of ASCII (T1: Spanish). */
const CHARS = [...ASCII, ...'áéíóúüñÁÉÍÓÚÜÑ¿¡'];
/** Capitals are this tall (px) at size 8, for every font. */
const CAP_AT_SIZE_8 = 14;

const FONTS = [
  {
    source: 'art/fonts/m5x7.ttf',
    name: 'm5x7',
    credit: 'm5x7 by Daniel Linssen (https://managore.itch.io/m5x7), CC0 1.0.',
    unitsPerPixel: 64,
    /**
     * Rows above the baseline and below it. Capitals are 7 tall and an accent
     * adds 3. Keep ascent - 7 even, or m5x7-mid's 1.5x rounding changes shape.
     */
    ascent: 11,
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
    ascent: 11,
    descent: 2,
    capRows: 7,
    lineHeight: 11,
    scale: 2,
    atlasWidth: 128,
    bold: true,
  },
  {
    // Between m5x7 at 1x and 2x: redrawn on a 1.5x grid (capitals 10 px) with
    // every stroke 2 px wide and 1 px high. Plain 1.5x scaling would make some
    // strokes thicker than others.
    source: 'art/fonts/m5x7.ttf',
    name: 'm5x7-mid',
    credit:
      'm5x7 by Daniel Linssen (https://managore.itch.io/m5x7), CC0 1.0, redrawn larger.',
    unitsPerPixel: 64,
    ascent: 11,
    descent: 2,
    capRows: 7,
    lineHeight: 15,
    scale: 1,
    atlasWidth: 128,
    mid: true,
  },
  {
    // The menus' block capitals (A15), drawn as a grid in a text file. Small
    // letters use the capitals' drawings.
    source: 'art/fonts/block.txt',
    name: 'block',
    credit: 'Drawn for this game.',
    grid: true,
    ascent: 11,
    descent: 2,
    capRows: 7,
    lineHeight: 11,
    scale: 2,
    atlasWidth: 128,
  },
];

/** Redraws lit m5x7 pixels 1.5x apart, joining neighbours with even strokes. */
function midPixels(pixels) {
  const lit = new Set(pixels.map(([c, r]) => `${c},${r}`));
  const at = (c, r) => lit.has(`${c},${r}`);
  const m = (v) => Math.round(v * 1.5);
  const out = new Set();
  // Each dot is 2 px wide.
  const put = (x, y) => out.add(`${x},${y}`).add(`${x + 1},${y}`);
  for (const [c, r] of pixels) {
    put(m(c), m(r));
    if (at(c + 1, r)) for (let x = m(c); x <= m(c + 1); x++) put(x, m(r));
    if (at(c, r + 1)) for (let y = m(r); y <= m(r + 1); y++) put(m(c), y);
    for (const d of [-1, 1]) {
      if (!at(c + d, r + 1) || at(c + d, r) || at(c, r + 1)) continue;
      if (m(r + 1) - m(r) === 2) put(m(c), m(r) + 1);
      if (Math.abs(m(c + d) - m(c)) === 2) put(m(c) + d, m(r + 1));
    }
  }
  return [...out].map((key) => key.split(',').map(Number));
}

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

/** Finds a letter's lit area, so the atlas only stores what's drawn. */
function trim({ char, advance, pixels }) {
  const cols = pixels.map(([c]) => c);
  const rows = pixels.map(([, r]) => r);
  const left = pixels.length ? Math.min(...cols) : 0;
  const top = pixels.length ? Math.min(...rows) : 0;
  const width = pixels.length ? Math.max(...cols) - left + 1 : 0;
  const height = pixels.length ? Math.max(...rows) - top + 1 : 0;
  return { char, advance, pixels, left, top, width, height, x: 0, y: 0 };
}

/** Reads a grid font: each character's rows, like 'xx.'. */
function readGrid(source) {
  const lines = readFileSync(source, 'utf8').split('\n');
  const chars = new Map();
  for (const line of lines) {
    if (line && !line.startsWith('# ')) {
      const rows = line.slice(2).split('|');
      if (rows.length !== 7 || rows.some((r) => r.length !== rows[0].length)) {
        throw new Error(`${source}: "${line[0]}" isn't 7 even rows`);
      }
      chars.set(line[0], rows);
    }
  }
  return chars;
}

/** Accents for a grid letter `w` wide: two rows, with a 1-row gap below. */
const ACCENTS = {
  '\u0301': (w) => {
    const c = Math.floor(w / 2) - 1;
    return [' '.repeat(c + 1) + 'xx', ' '.repeat(c) + 'xx'];
  },
  '\u0308': (w) => Array(2).fill('xx' + ' '.repeat(w - 4) + 'xx'),
  '\u0303': () => [' xxx xx', 'xx xxx '],
};
/** Upside-down marks are the normal ones turned around. */
const TURNED = { '¿': '?', '¡': '!' };

/** `capTop` = rows kept free above the capitals, for accents. */
function gridGlyph(grid, char, capTop) {
  if (char === ' ') return { advance: 4, pixels: [] };
  // 'É' -> 'E' and its accent as a separate character.
  const [letter, accent] = char.toUpperCase().normalize('NFD');
  let rows = grid.get(TURNED[char] ?? letter);
  if (!rows) return null;
  if (TURNED[char]) {
    rows = rows.map((r) => [...r].reverse().join('')).reverse();
  }
  const lit = (lines, top) =>
    lines.flatMap((cells, r) =>
      [...cells].flatMap((cell, c) => (cell === 'x' ? [[c, r + top]] : [])),
    );
  const width = rows[0].length;
  const pixels = lit(rows, capTop);
  if (accent) pixels.push(...lit(ACCENTS[accent](width), capTop - 3));
  return { advance: width + 1, pixels };
}

function buildFont(cfg) {
  const grid = cfg.grid ? readGrid(cfg.source) : null;
  const font = grid ? null : opentype.loadSync(cfg.source);
  const sourceRows = cfg.ascent + cfg.descent;
  const cellHeight = cfg.mid ? Math.ceil(sourceRows * 1.5) : sourceRows;
  const capRows = cfg.mid ? 10 : cfg.capRows;
  const glyphs = CHARS.map((char) => {
    if (grid) {
      const drawn = gridGlyph(grid, char, cfg.ascent - cfg.capRows);
      return drawn && trim({ char, ...drawn });
    }
    const glyph = font.charToGlyph(char);
    if (glyph.index === 0) throw new Error(`${cfg.name} has no "${char}"`);
    let advance = Math.round(glyph.advanceWidth / cfg.unitsPerPixel);
    const polys = polygons(glyph.path);
    // Lit pixels as [column, row], row 0 = top of the cell.
    let pixels = [];
    for (let row = 0; row < sourceRows; row++) {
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
    if (cfg.mid) {
      pixels = midPixels(pixels);
      advance = Math.round(advance * 1.5);
    }
    return trim({ char, advance, pixels });
  }).filter(Boolean);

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
  const freeRows = cfg.ascent - cfg.capRows;
  const capTop = cfg.mid ? freeRows * 1.5 : freeRows;
  // The size whose capitals are CAP_AT_SIZE_8 * size / 8 tall.
  // Phaser only reads whole numbers here; pixelFont.ts sets m5x7-mid's 40/7.
  const size = (8 * S(capRows)) / CAP_AT_SIZE_8;

  const charLines = glyphs.map(
    (g) =>
      `    <char id="${g.char.charCodeAt(0)}" x="${S(g.x)}" y="${S(g.y)}" ` +
      `width="${S(g.width)}" height="${S(g.height)}" xoffset="${S(g.left)}" ` +
      `yoffset="${g.pixels.length ? S(g.top - capTop) : 0}" xadvance="${S(g.advance)}" page="0" chnl="15"/>`,
  );
  const xml = `<?xml version="1.0"?>
<!-- Generated by scripts/build-font.mjs from ${cfg.source}. Don't edit by hand. -->
<!-- ${cfg.credit} -->
<font>
  <info face="${cfg.name}" size="${size}" bold="0" italic="0" smooth="0"/>
  <common lineHeight="${S(cfg.lineHeight)}" base="${S(capRows)}" scaleW="${W}" scaleH="${H}" pages="1"/>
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
