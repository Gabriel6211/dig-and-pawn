// Turns the AI-made customer sheet (art/sprites/customers-ai-sheet.png) into
// one 72x72 sprite sheet per customer type in public/assets/sprites (A6).
//
// The source is "fake" pixel art from an image AI: 8 directions x 6 rows
// (each customer has a standing row and a walking row), each art pixel about
// 2.5-3 image pixels but not on an exact grid, on a dark blurred background.
// Like the player (docs/ART.md), each character is:
//
// 1. Cut out: the background is a smooth blur, so it's grown from the cell's
//    border only through small colour steps; it stops at the character's
//    sharp edge, even where the black outline has a gap.
// 2. Shrunk to true pixels: each new pixel takes the most common colour in the
//    middle of its block (AI pixels are cleanest there), or stays clear if
//    the block is mostly background. Loose specks are dropped.
// 3. Placed in a 72x72 frame, feet on the bottom row, centred.
//
// Tags: idle-right, walk-right (mirrored for left), idle-up / walk-up (from
// behind), idle-down / walk-down (facing you).
//
// Run: node scripts/convert-customers.mjs

import { writeFileSync } from 'node:fs';
import { decodePng, encodePng } from './png.mjs';

const SOURCE = 'art/sprites/customers-ai-sheet.png';
const OUT = 'public/assets/sprites';
const COLS = 8;
const ROWS = 6;
/** Image pixels per art pixel: makes them about the player's height (65). */
const BLOCK = 2.45;
/** Background steps bigger than this (summed RGB) are the character's edge. */
const STEP = 24;
/** Darker than this is the outline, never background. */
const OUTLINE = 22;
const FRAME = 72;
/** How far (image px) a cell's window reaches into the rows above and below. */
const OVERLAP = 24;

/** Source columns: 4 = from behind, 6 = side view facing right, 0 = front. */
const SIDE = 6;
const BACK = 4;
const FRONT = 0;
/** Each customer's rows in the source: standing, then mid-step. */
const CUSTOMERS = {
  'char-tourist': { stand: 0, step: 1 },
  'char-collector': { stand: 2, step: 3 },
  // Her walking row runs off the bottom of the image (no feet): she walks
  // with a bob on her standing frames until a new sheet gives her feet.
  'char-bargain-hunter': { stand: 4, step: null },
};

const src = decodePng(SOURCE);
const { width: SW, height: SH, rgba } = src;
const cellW = SW / COLS;
const cellH = SH / ROWS;
const lum = (i) =>
  0.3 * rgba[i * 4] + 0.59 * rgba[i * 4 + 1] + 0.11 * rgba[i * 4 + 2];
const step = (a, b) =>
  Math.abs(rgba[a * 4] - rgba[b * 4]) +
  Math.abs(rgba[a * 4 + 1] - rgba[b * 4 + 1]) +
  Math.abs(rgba[a * 4 + 2] - rgba[b * 4 + 2]);

/** The character in source cell (row, col) as rows of [r,g,b] or null. */
function cutOut(row, col) {
  const x0 = Math.round(col * cellW);
  // The rows aren't spaced exactly evenly: feet reach a little past the
  // cell, so look a bit into the neighbours (their bits are dropped below).
  const y0 = Math.max(0, Math.round(row * cellH) - OVERLAP);
  const x1 = Math.round((col + 1) * cellW);
  const y1 = Math.min(SH, Math.round((row + 1) * cellH) + OVERLAP);
  const bg = new Uint8Array(SW * SH);
  const stack = [];
  for (let x = x0; x < x1; x++) stack.push(x + y0 * SW, x + (y1 - 1) * SW);
  for (let y = y0; y < y1; y++) stack.push(x0 + y * SW, x1 - 1 + y * SW);
  for (const i of stack) bg[i] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % SW;
    const y = Math.floor(i / SW);
    for (const [q, qx, qy] of [
      [i + 1, x + 1, y],
      [i - 1, x - 1, y],
      [i + SW, x, y + 1],
      [i - SW, x, y - 1],
    ]) {
      if (qx < x0 || qx >= x1 || qy < y0 || qy >= y1 || bg[q]) continue;
      if (step(q, i) > STEP || lum(q) < OUTLINE) continue;
      bg[q] = 1;
      stack.push(q);
    }
  }

  const nx = Math.floor((x1 - x0) / BLOCK);
  const ny = Math.floor((y1 - y0) / BLOCK);
  const px = [];
  for (let j = 0; j < ny; j++) {
    const line = [];
    for (let i = 0; i < nx; i++) {
      const bins = new Map();
      let fg = 0;
      let total = 0;
      const ya = Math.floor(y0 + (j + 0.2) * BLOCK);
      const yb = Math.ceil(y0 + (j + 0.8) * BLOCK);
      const xa = Math.floor(x0 + (i + 0.2) * BLOCK);
      const xb = Math.ceil(x0 + (i + 0.8) * BLOCK);
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          const k = y * SW + x;
          total++;
          if (bg[k]) continue;
          fg++;
          const key =
            ((rgba[k * 4] >> 4) << 8) |
            ((rgba[k * 4 + 1] >> 4) << 4) |
            (rgba[k * 4 + 2] >> 4);
          const bin = bins.get(key) ?? [0, 0, 0, 0];
          bin[0]++;
          bin[1] += rgba[k * 4];
          bin[2] += rgba[k * 4 + 1];
          bin[3] += rgba[k * 4 + 2];
          bins.set(key, bin);
        }
      }
      if (fg * 2 <= total) {
        line.push(null);
        continue;
      }
      const [n, r, g, b] = [...bins.values()].sort((p, q) => q[0] - p[0])[0];
      line.push([Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
    }
    px.push(line);
  }

  // Keep the biggest connected shape, cropped to its box.
  const seen = px.map((line) => line.map(() => false));
  let best = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (!px[j][i] || seen[j][i]) continue;
      const shape = [];
      const todo = [[i, j]];
      seen[j][i] = true;
      while (todo.length) {
        const [a, b] = todo.pop();
        shape.push([a, b]);
        for (const [u, v] of [
          [a + 1, b],
          [a - 1, b],
          [a, b + 1],
          [a, b - 1],
        ]) {
          if (u < 0 || v < 0 || u >= nx || v >= ny) continue;
          if (!px[v][u] || seen[v][u]) continue;
          seen[v][u] = true;
          todo.push([u, v]);
        }
      }
      if (shape.length > best.length) best = shape;
    }
  }
  const keep = new Set(best.map(([a, b]) => b * nx + a));
  const xs = best.map(([a]) => a);
  const ys = best.map(([, b]) => b);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const out = [];
  for (let j = minY; j <= maxY; j++) {
    const line = [];
    for (let i = minX; i <= maxX; i++) {
      line.push(keep.has(j * nx + i) ? px[j][i] : null);
    }
    out.push(line);
  }
  return out;
}

for (const [key, rows] of Object.entries(CUSTOMERS)) {
  // Each walk is a step frame then the standing frame. Without a step row,
  // the standing frame lifted 1 px stands in for the step (a bob).
  const stepOf = (col) =>
    rows.step === null ? [rows.stand, col, 1] : [rows.step, col, 0];
  // [source row, source column, lift in px]
  const cells = [
    [rows.stand, SIDE, 0], // 0 idle-right
    stepOf(SIDE), // 1-2 walk-right
    [rows.stand, SIDE, 0],
    [rows.stand, BACK, 0], // 3 idle-up (from behind)
    [rows.stand, FRONT, 0], // 4 idle-down (facing you)
    stepOf(BACK), // 5-6 walk-up
    [rows.stand, BACK, 0],
    stepOf(FRONT), // 7-8 walk-down
    [rows.stand, FRONT, 0],
  ];
  const width = FRAME * cells.length;
  const sheet = new Uint8Array(width * FRAME * 4);
  cells.forEach(([row, col, lift], f) => {
    const art = cutOut(row, col);
    const h = art.length;
    const w = art[0].length;
    if (h > FRAME || w > FRAME) throw new Error(`${key}: ${w}x${h} too big`);
    const left = f * FRAME + Math.floor((FRAME - w) / 2);
    const top = FRAME - h - lift; // feet on the bottom row
    art.forEach((line, j) =>
      line.forEach((c, i) => {
        if (!c) return;
        const o = ((top + j) * width + left + i) * 4;
        sheet.set([c[0], c[1], c[2], 255], o);
      }),
    );
    console.log(`${key} frame ${f}: ${w}x${h}`);
  });
  writeFileSync(`${OUT}/${key}.png`, encodePng(width, FRAME, sheet));
  const frames = Object.fromEntries(
    cells.map((_, f) => [
      String(f),
      {
        frame: { x: f * FRAME, y: 0, w: FRAME, h: FRAME },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: FRAME, h: FRAME },
        sourceSize: { w: FRAME, h: FRAME },
        duration: [1, 2, 5, 6, 7, 8].includes(f) ? 180 : 1000,
      },
    ]),
  );
  const tag = (name, from, to) => ({ name, from, to, direction: 'forward' });
  const json = {
    frames,
    meta: {
      app: 'scripts/convert-customers.mjs',
      version: '1',
      image: `${key}.png`,
      format: 'RGBA8888',
      size: { w: width, h: FRAME },
      scale: '1',
      frameTags: [
        tag('idle-right', 0, 0),
        tag('walk-right', 1, 2),
        tag('idle-up', 3, 3),
        tag('idle-down', 4, 4),
        tag('walk-up', 5, 6),
        tag('walk-down', 7, 8),
      ],
      layers: [],
      slices: [],
    },
  };
  writeFileSync(`${OUT}/${key}.json`, JSON.stringify(json, null, 1) + '\n');
}
