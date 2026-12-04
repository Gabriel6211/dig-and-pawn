// Turns the owner's Meshy AI detectorist sheets (art/sprites/detectorist-*-ai-sheet.png)
// into, for each of the two characters:
//
// - public/assets/sprites/char-player-<who>.png/json: the run's sprite sheet,
//   96x72 frames (72 is too narrow for the detector held out to one side).
// - public/assets/sprites/keeper-<who>.png: the shopkeeper, waist-up.
//
// The source is "fake" pixel art: soft edges, no real pixel grid, each row of
// figures at its own size. Each figure is:
//
// 1. Cut out: near-white joined to the picture's edge is background, and so
//    are the white gaps it encloses (between the legs, inside the coil).
// 2. Shrunk to true pixels, each row by its own amount, so the character is
//    equally tall in every row. Each pixel is the average of its block, left
//    out where the block is mostly background; blurry rim pixels don't count,
//    so there's no pale halo. Then the colours are reduced to one palette.
// 3. Placed in its frame: boots just above the bottom edge, head and shoulders lined
//    up with the row's first figure, as the AI doesn't space them evenly.
//
// Run: node scripts/convert-detectorists.mjs

import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { decodePng, encodePng } from './png.mjs';

const OUT = 'public/assets/sprites';
const FRAME_W = 96;
const FRAME_H = 72;
/** Frames per row of the sheet: one long row is too wide for some GPUs. */
const SHEET_COLS = 8;
/** Room under the boots: from the front the coil reaches lower than them. */
const GROUND = 2;
/** How tall a standing character is, in pixels. */
const HEIGHT = 66;
const COLORS = 64;
/** Darker than this (lowest channel) is never background. */
const WHITE = 190;

/**
 * Where everything is in the sources. A row: its box [x0, x1, y0, y1], the
 * height of a standing figure in image px, and (dig only) each figure's own
 * x range, since the laid-down detector isn't attached to the figure.
 */
const CHARACTERS = {
  female: {
    rows: {
      down: { box: [150, 1180, 34, 156], tall: 115 },
      'down-right': { box: [150, 1180, 158, 282], tall: 115 },
      right: { box: [150, 1180, 283, 406], tall: 118 },
      'up-right': { box: [150, 1180, 408, 535], tall: 120 },
      up: { box: [150, 1180, 537, 666], tall: 123 },
      idle: { box: [845, 1520, 706, 846], tall: 125 },
      dig: {
        box: [5, 815, 706, 846],
        tall: 128,
        cells: [
          [10, 115],
          [135, 272],
          [275, 420],
          [422, 550],
          [560, 680],
          [690, 800],
        ],
      },
    },
    keeper: { box: [1225, 1520, 45, 395], belt: 355 },
  },
  male: {
    rows: {
      down: { box: [150, 1100, 34, 142], tall: 101 },
      'down-right': { box: [150, 1100, 143, 247], tall: 101 },
      right: { box: [150, 1100, 249, 356], tall: 102 },
      'up-right': { box: [150, 1100, 358, 468], tall: 105 },
      up: { box: [150, 1100, 470, 581], tall: 106 },
      idle: { box: [135, 1100, 722, 850], tall: 122 },
      dig: {
        box: [135, 1100, 604, 719],
        tall: 110,
        cells: [
          [140, 245],
          [290, 410],
          [445, 575],
          [605, 725],
          [770, 895],
          [940, 1055],
        ],
      },
    },
    keeper: { box: [1155, 1520, 222, 690], belt: 637 },
  },
};
/** The shopkeeper's height from hair to belt, in pixels. */
const KEEPER_HEIGHT = 88;

const WALK = [0, 1, 2, 3, 4, 5];
/** A slow breath; the fourth is her hand to the headphones. */
const IDLE_MS = [1200, 500, 500, 700, 500, 500];
const SWEEP_MS = 320;
const WALK_MS = 80;
/**
 * The sheet's tags: which figures of which row, and ms per frame. Standing
 * facing anywhere but down is one steady figure of that direction's row.
 */
const TAGS = [
  ['idle-down', 'idle', WALK, IDLE_MS],
  ['idle-down-right', 'down-right', [4], 1000],
  ['idle-right', 'right', [2], 1000],
  ['idle-up-right', 'up-right', [0], 1000],
  ['idle-up', 'up', [0], 1000],
  ['walk-down', 'down', WALK, WALK_MS],
  ['walk-down-right', 'down-right', WALK, WALK_MS],
  ['walk-right', 'right', WALK, WALK_MS],
  ['walk-up-right', 'up-right', WALK, WALK_MS],
  ['walk-up', 'up', WALK, WALK_MS],
  // Standing over a signal: the row's figures that differ most in the coil
  // and least in the legs.
  ['sweep-down', 'down', [2, 4, 5, 4], SWEEP_MS],
  ['sweep-down-right', 'down-right', [0, 5], SWEEP_MS],
  ['sweep-right', 'right', [0, 1], SWEEP_MS],
  ['sweep-up-right', 'up-right', [1, 2], SWEEP_MS],
  ['sweep-up', 'up', [0, 2], SWEEP_MS],
  ['dig-right', 'dig', [1, 2, 3, 4], 200],
];

/** True background pixels: white joined to the edge, plus enclosed gaps. */
function findBackground({ width: W, height: H, rgba }) {
  const bg = new Uint8Array(W * H);
  const seen = new Uint8Array(W * H);
  const low = (i) => Math.min(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || low(start) < WHITE) continue;
    const area = [start];
    seen[start] = 1;
    let sum = 0;
    for (let at = 0; at < area.length; at++) {
      const i = area[at];
      sum += low(i);
      const x = i % W;
      for (const [q, ok] of [
        [i + 1, x < W - 1],
        [i - 1, x > 0],
        [i + W, i + W < W * H],
        [i - W, i >= W],
      ]) {
        if (!ok || seen[q] || low(q) < WHITE) continue;
        seen[q] = 1;
        area.push(q);
      }
    }
    // Small or creamy bright spots are highlights (buckle, eyes, metal).
    if (area.length > 5000 || (area.length >= 8 && sum / area.length > 224)) {
      for (const i of area) bg[i] = 1;
    }
  }
  return bg;
}

/** Figures in a row, each a list of source pixel indexes, left to right. */
function findFigures(src, bg, { box, cells }) {
  const { width: W } = src;
  const [x0, x1, y0, y1] = box;
  const seen = new Set();
  const blobs = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const start = y * W + x;
      if (bg[start] || seen.has(start)) continue;
      const blob = [start];
      seen.add(start);
      for (let at = 0; at < blob.length; at++) {
        const i = blob[at];
        for (const d of [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1]) {
          const q = i + d;
          const qx = q % W;
          const qy = Math.floor(q / W);
          if (qx < x0 || qx >= x1 || qy < y0 || qy >= y1) continue;
          if (bg[q] || seen.has(q)) continue;
          seen.add(q);
          blob.push(q);
        }
      }
      blobs.push(blob);
    }
  }
  if (!cells) {
    const figures = blobs.filter((b) => b.length > 1000);
    if (figures.length !== 6) throw new Error(`${figures.length} figures`);
    return figures.sort((a, b) => minX(a, W) - minX(b, W));
  }
  // Every blob in the cell: the detector on the ground, flying sand.
  return cells.map(([a, b]) =>
    blobs
      .filter(
        (blob) => blob.length > 2 && minX(blob, W) >= a && minX(blob, W) < b,
      )
      .flat(),
  );
}

function minX(pixels, W) {
  return pixels.reduce((least, i) => Math.min(least, i % W), W);
}

/** Shrinks a figure: a Map "x,y" -> [r,g,b], from its own top-left corner. */
function shrink(src, bg, pixels, block) {
  const { width: W, rgba } = src;
  const mine = new Set(pixels);
  const left = minX(pixels, W);
  const top = pixels.reduce((t, i) => Math.min(t, Math.floor(i / W)), 1e9);
  const right = pixels.reduce((r, i) => Math.max(r, i % W), 0);
  const bottom = pixels.reduce((b, i) => Math.max(b, Math.floor(i / W)), 0);
  const out = [];
  // Counted up from the boots, so they always fill the bottom row.
  const rows = Math.ceil((bottom + 1 - top) / block);
  const cols = Math.ceil((right + 1 - left) / block);
  for (let j = 0; j < rows; j++) {
    const ya = bottom + 1 - (rows - j) * block;
    for (let i = 0; i < cols; i++) {
      const xa = left + i * block;
      let cover = 0;
      let weight = 0;
      const sum = [0, 0, 0];
      const spare = [0, 0, 0, 0];
      for (let y = Math.floor(ya); y < ya + block; y++) {
        const wy = Math.min(y + 1, ya + block) - Math.max(y, ya);
        for (let x = Math.floor(xa); x < xa + block; x++) {
          const w = wy * (Math.min(x + 1, xa + block) - Math.max(x, xa));
          const q = y * W + x;
          if (w <= 0 || !mine.has(q)) continue;
          cover += w;
          const rim =
            (bg[q + 1] || bg[q - 1] || bg[q + W] || bg[q - W]) &&
            Math.max(rgba[q * 4], rgba[q * 4 + 1], rgba[q * 4 + 2]) > 60;
          if (rim) {
            spare[3] += w;
            for (let c = 0; c < 3; c++) spare[c] += w * rgba[q * 4 + c];
            continue;
          }
          weight += w;
          for (let c = 0; c < 3; c++) sum[c] += w * rgba[q * 4 + c];
        }
      }
      if (cover < 0.5 * block * block) continue;
      out.push({
        x: i,
        y: j,
        rgb:
          weight > 0
            ? sum.map((v) => v / weight)
            : // Only rim: it's the outline, blurred.
              spare.slice(0, 3).map((v) => (v / spare[3]) * 0.3),
      });
    }
  }
  return { pixels: out, width: cols, height: rows };
}

/** A palette of `count` colours by splitting the widest box (median cut). */
function makePalette(colors, count) {
  const boxes = [colors];
  const spread = (box) => {
    let best = { size: -1, c: 0 };
    for (let c = 0; c < 3; c++) {
      let lo = 255;
      let hi = 0;
      for (const p of box) {
        lo = Math.min(lo, p[c]);
        hi = Math.max(hi, p[c]);
      }
      if (hi - lo > best.size) best = { size: hi - lo, c };
    }
    return best;
  };
  while (boxes.length < count) {
    const ranked = boxes
      .map((box, i) => ({ i, box, ...spread(box) }))
      .filter((b) => b.box.length > 1 && b.size > 0)
      .sort(
        (a, b) =>
          b.size * Math.cbrt(b.box.length) - a.size * Math.cbrt(a.box.length),
      );
    if (!ranked.length) break;
    const { i, box, c } = ranked[0];
    box.sort((a, b) => a[c] - b[c]);
    const half = box.length >> 1;
    boxes.splice(i, 1, box.slice(0, half), box.slice(half));
  }
  return boxes.map((box) =>
    [0, 1, 2].map((c) =>
      Math.round(box.reduce((sum, p) => sum + p[c], 0) / box.length),
    ),
  );
}

function nearest(palette, rgb) {
  let best = palette[0];
  let bestD = Infinity;
  for (const p of palette) {
    const d =
      2 * (p[0] - rgb[0]) ** 2 +
      4 * (p[1] - rgb[1]) ** 2 +
      3 * (p[2] - rgb[2]) ** 2;
    if (d < bestD) [best, bestD] = [p, d];
  }
  return best;
}

/** How far to move `figure` sideways so its top half best covers `base`'s. */
function lineUp(figure, base) {
  const luma = ({ rgb }) => rgb[0] + rgb[1] + rgb[2];
  const grid = new Map(
    base.pixels.map((p) => [`${p.x},${base.height - p.y}`, luma(p)]),
  );
  const top = figure.pixels.filter((p) => p.y < HEIGHT * 0.45);
  let best = { dx: 0, score: Infinity };
  for (let dx = -40; dx <= 40; dx++) {
    for (const dy of [-2, -1, 0, 1, 2]) {
      let score = 0;
      for (const p of top) {
        const other = grid.get(`${p.x + dx},${figure.height - p.y + dy}`);
        score += other === undefined ? 400 : Math.abs(other - luma(p));
      }
      if (score < best.score) best = { dx, score };
    }
  }
  return best.dx;
}

/** The middle of a figure's head and shoulders. */
function middle(figure) {
  const xs = figure.pixels.filter((p) => p.y < HEIGHT * 0.5).map((p) => p.x);
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Where the boots end: below the body, not the coil beside it. */
function bootsBottom(figure, centre) {
  return (
    1 +
    Math.max(
      ...figure.pixels
        .filter((p) => Math.abs(p.x - centre) < 9)
        .map((p) => p.y),
    )
  );
}

for (const [who, { rows, keeper }] of Object.entries(CHARACTERS)) {
  const src = decodePng(`art/sprites/detectorist-${who}-ai-sheet.png`);
  const bg = findBackground(src);
  const placed = {}; // row -> figures as [{x, y, rgb}] in frame coordinates
  for (const [name, row] of Object.entries(rows)) {
    const figures = findFigures(src, bg, row).map((pixels) =>
      shrink(src, bg, pixels, row.tall / HEIGHT),
    );
    const base = figures[0];
    const centre = middle(base);
    placed[name] = figures.map((figure) => {
      // Kneeling looks nothing like standing: line the dig up by its middle.
      const shift =
        name === 'dig'
          ? 0
          : Math.round(FRAME_W / 2 - centre + lineUp(figure, base));
      const dx = shift || Math.round(FRAME_W / 2 - digMiddle(figure));
      const drop =
        FRAME_H -
        (name === 'dig'
          ? figure.height
          : bootsBottom(figure, FRAME_W / 2 - dx) + GROUND);
      return figure.pixels
        .map((p) => ({ x: p.x + dx, y: p.y + drop, rgb: p.rgb }))
        .filter((p) => {
          const inside = p.x >= 0 && p.x < FRAME_W && p.y >= 0;
          if (!inside) console.warn(`${who} ${name}: cut pixel ${p.x},${p.y}`);
          return inside && p.y < FRAME_H;
        });
    });
  }
  const palette = makePalette(
    Object.values(placed)
      .flat(2)
      .map((p) => p.rgb),
    COLORS,
  );

  const frames = [];
  const frameTags = [];
  for (const [name, row, list, ms] of TAGS) {
    const from = frames.length;
    for (const n of list)
      frames.push({ pixels: placed[row][n], ms: ms[n] ?? ms });
    frameTags.push({ name, from, to: frames.length - 1, direction: 'forward' });
  }
  const width = SHEET_COLS * FRAME_W;
  const height = Math.ceil(frames.length / SHEET_COLS) * FRAME_H;
  const frameX = (f) => (f % SHEET_COLS) * FRAME_W;
  const frameY = (f) => Math.floor(f / SHEET_COLS) * FRAME_H;
  const rgba = Buffer.alloc(width * height * 4);
  frames.forEach(({ pixels }, f) => {
    for (const { x, y, rgb } of pixels) {
      const at = ((frameY(f) + y) * width + frameX(f) + x) * 4;
      rgba.set([...nearest(palette, rgb), 255], at);
    }
  });
  const key = `char-player-${who}`;
  writeFileSync(`${OUT}/${key}.png`, encodePng(width, height, rgba));
  const box = { x: 0, y: 0, w: FRAME_W, h: FRAME_H };
  const json = {
    frames: Object.fromEntries(
      frames.map(({ ms }, f) => [
        String(f),
        {
          frame: { ...box, x: frameX(f), y: frameY(f) },
          rotated: false,
          trimmed: false,
          spriteSourceSize: box,
          sourceSize: { w: FRAME_W, h: FRAME_H },
          duration: ms,
        },
      ]),
    ),
    meta: {
      app: 'scripts/convert-detectorists.mjs',
      version: '1',
      image: `${key}.png`,
      format: 'RGBA8888',
      size: { w: width, h: height },
      scale: '1',
      frameTags,
      layers: [],
      slices: [],
    },
  };
  writeFileSync(`${OUT}/${key}.json`, JSON.stringify(json, null, 1) + '\n');

  // The shopkeeper: one big figure, cut off below the belt.
  const [kx0, kx1, ky0, ky1] = keeper.box;
  const inBox = [];
  for (let y = ky0; y < ky1; y++) {
    for (let x = kx0; x < kx1; x++) {
      if (!bg[y * src.width + x]) inBox.push(y * src.width + x);
    }
  }
  const top = Math.floor(inBox[0] / src.width);
  const figure = shrink(src, bg, inBox, (keeper.belt - top) / KEEPER_HEIGHT);
  const keeperPalette = makePalette(
    figure.pixels.map((p) => p.rgb),
    COLORS,
  );
  const big = Buffer.alloc(figure.width * figure.height * 4);
  for (const { x, y, rgb } of figure.pixels) {
    big.set([...nearest(keeperPalette, rgb), 255], (y * figure.width + x) * 4);
  }
  writeFileSync(
    `${OUT}/keeper-${who}.png`,
    encodePng(figure.width, figure.height, big),
  );
  console.log(
    who,
    `${frames.length} frames, keeper ${figure.width}x${figure.height}`,
  );
}

/** A digging figure's middle: its head's, where the laid-down detector isn't. */
function digMiddle(figure) {
  const rows = figure.pixels.map((p) => p.y);
  const head = Math.min(...rows) + 16;
  const xs = figure.pixels.filter((p) => p.y < head).map((p) => p.x);
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}
